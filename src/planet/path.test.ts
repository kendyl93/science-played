import { describe, expect, it } from 'vitest'
import { SPACING, buildPath } from './path'

describe('planet path', () => {
  it.each([1, 2, 5])('has one stop per mission, in order, along the path (%i)', (n) => {
    const p = buildPath(n)
    expect(p.stops).toHaveLength(n)
    expect(p.stopS).toHaveLength(n)
    for (let i = 1; i < n; i++) expect(p.stopS[i]).toBeGreaterThan(p.stopS[i - 1] + SPACING * 0.9)
    expect(p.length).toBeGreaterThan(p.stopS[n - 1])
  })

  it('passes exactly through each stop', () => {
    const p = buildPath(3)
    p.stops.forEach((st, i) => {
      const q = p.at(p.stopS[i])
      expect(Math.hypot(q.x - st.x, q.z - st.z)).toBeLessThan(1e-6)
      expect(p.nearest(st.x, st.z).d).toBeLessThan(0.05)
    })
  })

  it('moves smoothly: equal steps of s are about equal steps in space', () => {
    const p = buildPath(2)
    let worst = 0
    for (let s = 0; s < p.length - 0.5; s += 0.5) {
      const a = p.at(s), b = p.at(s + 0.5)
      worst = Math.max(worst, Math.abs(Math.hypot(b.x - a.x, b.z - a.z) - 0.5))
    }
    expect(worst).toBeLessThan(0.02)
  })

  it('winds: the path leaves the straight line between two stops', () => {
    const p = buildPath(2)
    // an S crosses the chord in the middle, so look a quarter of the way along
    const mid = p.at(p.stopS[0] + (p.stopS[1] - p.stopS[0]) / 4)
    const a = p.stops[0], b = p.stops[1]
    // distance of the midpoint from the chord
    const dist = Math.abs((b.x - a.x) * (a.z - mid.z) - (a.x - mid.x) * (b.z - a.z)) / Math.hypot(b.x - a.x, b.z - a.z)
    expect(dist).toBeGreaterThan(0.8)
  })

  it('clamps at both ends and points forward', () => {
    const p = buildPath(2)
    expect(p.at(-5)).toEqual(p.at(0))
    expect(p.at(p.length + 5)).toEqual(p.at(p.length))
    const t = p.tangent(p.stopS[0])
    expect(Math.hypot(t.x, t.z)).toBeCloseTo(1, 5)
    expect(t.x).toBeGreaterThan(0)
  })

  it('nearest reports distance and arc length', () => {
    const p = buildPath(2)
    const on = p.at(10)
    expect(p.nearest(on.x, on.z).s).toBeCloseTo(10, 1)
    const off = p.nearest(on.x, on.z + 30)
    expect(off.d).toBeGreaterThan(20)
  })

  it('agrees with a brute-force search, and gives up past maxD', () => {
    const p = buildPath(3)
    const brute = (x: number, z: number) => {
      let best = Infinity
      for (let i = 0; i < p.samples.length - 1; i++) {
        const a = p.samples[i], b = p.samples[i + 1]
        const dx = b.x - a.x, dz = b.z - a.z
        const k = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
        best = Math.min(best, Math.hypot(x - a.x - dx * k, z - a.z - dz * k))
      }
      return best
    }
    for (const [x, z] of [[3, 4], [20, -9], [41, 2], [-12, 8], [30, 14], [10, 0.5]]) expect(p.nearest(x, z).d).toBeCloseTo(brute(x, z), 2)
    expect(p.nearest(0, 200, 16)).toEqual({ d: 16, s: 0 })
  })
})
