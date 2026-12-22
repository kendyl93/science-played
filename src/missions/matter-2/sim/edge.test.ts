import { describe, expect, it } from 'vitest'
import { edgePointer, insetsFor, type EdgeView } from './edge'

const view: EdgeView = { w: 1000, h: 600, tanH: Math.tan((40 * Math.PI) / 360) }
const ins = { l: 30, r: 30, t: 90, b: 110 }

describe('the soft pointer', () => {
  it('a ring on the target when it is in sight and clear of the edges', () => {
    const p = edgePointer([0, 0, -10], view, ins)
    expect(p.onScreen).toBe(true)
    expect(p.x).toBeCloseTo(500, 6)
    expect(p.y).toBeCloseTo(300, 6)
  })

  it('an arrow at the right edge for a target off to the right', () => {
    const p = edgePointer([40, 0, -10], view, ins)
    expect(p.onScreen).toBe(false)
    expect(p.x).toBeCloseTo(1000 - ins.r, 6)
    expect(p.y).toBeCloseTo(300, 6)
    expect(p.angle).toBeCloseTo(0, 6)
  })

  it('an arrow at the top for a target above, pointing up', () => {
    const p = edgePointer([0, 40, -10], view, ins)
    expect(p.onScreen).toBe(false)
    expect(p.y).toBeCloseTo(ins.t, 6)
    expect(p.angle).toBeCloseTo(-Math.PI / 2, 6)
  })

  it('keeps clear of the controls at the bottom', () => {
    const p = edgePointer([0, -40, -10], view, ins)
    expect(p.y).toBeCloseTo(600 - ins.b, 6)
    expect(p.angle).toBeCloseTo(Math.PI / 2, 6)
  })

  it('a target in front but inside the inset margin counts as off-screen, and the arrow sits at the inset', () => {
    // just above the top inset
    const y = (300 - 60) / 300 // 60 px from the top of the screen: inside the 90 px inset
    const p = edgePointer([0, y * 10 * view.tanH, -10], view, ins)
    expect(p.onScreen).toBe(false)
    expect(p.y).toBeCloseTo(ins.t, 6)
  })

  it('a target behind the camera: an arrow toward the side it is on', () => {
    const left = edgePointer([-5, 0, 5], view, ins)
    expect(left.onScreen).toBe(false)
    expect(left.x).toBeCloseTo(ins.l, 6)
    expect(Math.abs(left.angle)).toBeCloseTo(Math.PI, 6)
    const right = edgePointer([5, 0, 5], view, ins)
    expect(right.x).toBeCloseTo(1000 - ins.r, 6)
  })

  it('a target straight behind: the arrow points down', () => {
    const p = edgePointer([0, 0, 5], view, ins)
    expect(p.onScreen).toBe(false)
    expect(p.angle).toBeCloseTo(Math.PI / 2, 6)
  })

  it('never lands outside the inset rectangle', () => {
    for (const v of [[100, 100, -1], [-100, 3, -2], [7, -50, 8], [0.1, 0.1, 30], [-3, 9, -0.02]] as const) {
      const p = edgePointer([...v], view, ins)
      expect(p.x).toBeGreaterThanOrEqual(ins.l - 1e-6)
      expect(p.x).toBeLessThanOrEqual(view.w - ins.r + 1e-6)
      expect(p.y).toBeGreaterThanOrEqual(ins.t - 1e-6)
      expect(p.y).toBeLessThanOrEqual(view.h - ins.b + 1e-6)
    }
  })

  it('the insets leave more room at the bottom on a phone', () => {
    expect(insetsFor(390, 844).b).toBeGreaterThan(insetsFor(1440, 900).b - 1)
    expect(insetsFor(390, 844).t).toBeGreaterThanOrEqual(96)
  })
})
