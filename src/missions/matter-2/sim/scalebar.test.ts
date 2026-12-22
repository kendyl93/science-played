import { describe, expect, it } from 'vitest'
import { DIVE_S, STOPS, viewMetersAt } from './intro'
import { counterText, DECADES, formatMeters, rulerAt, scaleBar } from './scalebar'

describe('formatMeters', () => {
  it('writes metres, mm, µm, nm, pm and fm', () => {
    expect(formatMeters(1)).toBe('1 m')
    expect(formatMeters(1e-3)).toBe('1 mm')
    expect(formatMeters(2e-6)).toBe('2 µm')
    expect(formatMeters(5e-9)).toBe('5 nm')
    expect(formatMeters(2e-10)).toBe('0.2 nm')
    expect(formatMeters(1e-10)).toBe('0.1 nm')
    expect(formatMeters(5e-11)).toBe('50 pm')
    expect(formatMeters(1e-14)).toBe('10 fm')
  })
})

describe('scaleBar', () => {
  it('stands for 1, 2 or 5 times a power of ten', () => {
    for (let p = 0; p <= DIVE_S; p += 0.2) {
      const b = scaleBar(viewMetersAt(p), 844)
      const lead = b.meters / Math.pow(10, Math.floor(Math.log10(b.meters) + 1e-9))
      expect([1, 2, 5].some((d) => Math.abs(lead - d) < 1e-6), `${p}: ${b.label}`).toBe(true)
    }
  })

  it('is between 72 and 180 px wide, on a phone and on a desktop', () => {
    for (const view of [390, 844, 900])
      for (let p = 0; p <= DIVE_S; p += 0.1) {
        const b = scaleBar(viewMetersAt(p), view)
        expect(b.px).toBeGreaterThanOrEqual(72 - 1e-6)
        expect(b.px).toBeLessThanOrEqual(180 + 1e-6)
      }
  })

  it('is exact: its pixels times the metres per pixel is what the label says', () => {
    const view = 1.6e-3, px = 900
    const b = scaleBar(view, px)
    expect(b.px * (view / px)).toBeCloseTo(b.meters, 12)
  })

  it('reads in the stop sizes at the stops: µm at the drop, nm at the molecule, pm at the atom', () => {
    expect(scaleBar(STOPS[0].view, 900).label).toMatch(/ µm$/)
    expect(scaleBar(STOPS[1].view, 900).label).toMatch(/ nm$/)
    expect(scaleBar(STOPS[2].view, 900).label).toMatch(/ pm$/)
  })

  it('the label steps down as the dive goes in: the bar never grows in real size', () => {
    let last = Infinity
    for (let p = 0; p <= DIVE_S; p += 0.04) {
      const b = scaleBar(viewMetersAt(p), 900)
      expect(b.meters).toBeLessThanOrEqual(last * 1.0000001)
      last = b.meters
    }
  })
})

describe('the counter of the dive', () => {
  it('reads three figures and the right unit', () => {
    expect(counterText(2.07e-3)).toEqual({ num: '2.07', unit: 'mm' })
    expect(counterText(8.12e-4)).toEqual({ num: '812', unit: 'µm' })
    expect(counterText(6.42e-8)).toEqual({ num: '64.2', unit: 'nm' })
    expect(counterText(1.62e-10)).toEqual({ num: '162', unit: 'pm' })
    expect(counterText(1e-3)).toEqual({ num: '1.00', unit: 'mm' })
  })
  it('passes 1 mm, 1 µm, 1 nm and 100 pm on its way down', () => {
    const seen = new Set<string>()
    for (let t = 0; t <= DIVE_S; t += 1 / 60) {
      const c = counterText(viewMetersAt(t))
      seen.add(c.unit)
    }
    expect([...seen]).toEqual(['mm', 'µm', 'nm', 'pm'])
  })
  it('puts its marker from 0 at 1 mm to 1 at 100 pm, in order', () => {
    expect(rulerAt(1e-3)).toBe(0)
    expect(rulerAt(1e-10)).toBe(1)
    expect(rulerAt(1e-6)).toBeCloseTo(3 / 7, 12)
    expect(DECADES.map((d) => rulerAt(Math.pow(10, d.log)))).toEqual([0, 3 / 7, 6 / 7, 1])
  })
})
