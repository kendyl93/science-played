import { describe, expect, it } from 'vitest'
import { CARD_WINDOWS, cardAt, DIVE_S, FALL_S, Intro, introMode, KEYS, monotone, pvAt, SHORT, STOPS, viewMetersAt, type IntroMode } from './intro'

/** run `secs` of frames at 60 per second */
const run = (i: Intro, secs: number, each?: () => void) => {
  for (let n = Math.round(secs * 60); n > 0; n--) {
    each?.()
    i.update(1 / 60)
  }
}

describe('which intro plays', () => {
  it('is full on the first run', () => {
    expect(introMode({ seen: false })).toBe('full')
  })
  it('is the 3 s version once it has been seen', () => {
    expect(introMode({ seen: true })).toBe('short')
  })
  it('is skipped entirely on a restart, seen or not', () => {
    expect(introMode({ seen: false, restart: true })).toBe('none')
    expect(introMode({ seen: true, restart: true })).toBe('none')
  })
  it('gives reduced motion the short one, even on the first run', () => {
    expect(introMode({ seen: false, reduced: true })).toBe('short')
  })
  it('an intro that is not played is already done', () => {
    const i = new Intro('none' satisfies IntroMode)
    expect(i.done).toBe(true)
    expect(i.card).toBeNull()
  })
})

describe('the real sizes', () => {
  it('has the three cards: a drop of about 1 mm, H₂O at 0.3 nm, hydrogen at 0.1 nm (106 pm)', () => {
    expect(STOPS.map((s) => s.size)).toEqual(['about 1 mm', 'about 0.3 nm', 'about 0.1 nm'])
    expect(STOPS[0].meters).toBe(1e-3)
    expect(STOPS[1].meters).toBe(3e-10)
    expect(STOPS[2].meters).toBeCloseTo(106e-12, 15)
  })
  it('zooms in: each card shows less of the world than the one before', () => {
    expect(STOPS[0].view).toBeGreaterThan(STOPS[1].view)
    expect(STOPS[1].view).toBeGreaterThan(STOPS[2].view)
  })
  it('the counter starts at the drop, passes the molecule and ends at the atom', () => {
    expect(viewMetersAt(0)).toBeCloseTo(STOPS[0].view, 12)
    // by the time the molecule is at its full size the view is about 0.7 nm wide
    expect(viewMetersAt(KEYS.t[4])).toBeGreaterThan(5e-10)
    expect(viewMetersAt(KEYS.t[4])).toBeLessThan(9e-10)
    expect(viewMetersAt(DIVE_S)).toBeCloseTo(STOPS[2].view, 18)
  })
  it('the counter spins down all the way: from 1 mm through 1 µm and 1 nm to the atom (162 pm)', () => {
    const reads: number[] = []
    for (let t = 0; t <= DIVE_S; t += 0.05) reads.push(viewMetersAt(t))
    for (const m of [1e-3, 1e-6, 1e-9, 2e-10]) expect(reads.some((v) => v < m) && reads.some((v) => v >= m), String(m)).toBe(true)
  })
})

describe('the dive never stops', () => {
  it('goes one way only, and moves at every moment: the counter and the dive never hold', () => {
    let lastView = Infinity, lastPv = -1
    for (let t = 0; t <= DIVE_S + 1e-9; t += 1 / 60) {
      const v = viewMetersAt(t), p = pvAt(t)
      expect(v).toBeLessThan(lastView)
      expect(p).toBeGreaterThan(lastPv)
      lastView = v
      lastPv = p
    }
  })
  it('has no stretch where the counter or the dive hold still, in any quarter second', () => {
    for (let t = 0; t + 0.25 <= DIVE_S; t += 0.25) {
      expect(Math.log10(viewMetersAt(t) / viewMetersAt(t + 0.25))).toBeGreaterThan(0.01)
      expect(pvAt(t + 0.25) - pvAt(t)).toBeGreaterThan(0.002)
    }
  })
  it('its speed changes smoothly: no jump at a keyframe', () => {
    const rate = (t: number) => (pvAt(t + 0.01) - pvAt(t - 0.01)) / 0.02
    for (const t of KEYS.t.slice(1, -1)) expect(Math.abs(rate(t + 0.05) - rate(t - 0.05))).toBeLessThan(0.08)
  })
  it('the monotone curve passes through its points and never overshoots', () => {
    const f = monotone([0, 1, 2, 4], [0, 1, 1.2, 5])
    expect([0, 1, 2, 4].map(f)).toEqual([0, 1, 1.2, 5])
    for (let x = 0; x <= 4; x += 0.05) expect(f(x)).toBeGreaterThanOrEqual(f(Math.max(0, x - 0.05)) - 1e-12)
    for (let x = 1; x <= 2; x += 0.05) expect(f(x)).toBeLessThanOrEqual(1.2 + 1e-12)
  })
})

describe('the cards', () => {
  it('slide in over the dive, one at a time, and out again', () => {
    expect(cardAt(0.2)).toBeNull()
    expect(cardAt(CARD_WINDOWS[0][0] + 0.05)?.index).toBe(0)
    expect(cardAt(CARD_WINDOWS[0][0] + 0.05)!.slide).toBeLessThan(0.2)
    expect(cardAt((CARD_WINDOWS[0][0] + CARD_WINDOWS[0][1]) / 2)!.slide).toBe(1)
    expect(cardAt(CARD_WINDOWS[0][1] - 0.05)!.slide).toBeLessThan(0.2)
    expect(cardAt(6)).toBeNull()
    expect(cardAt(9)?.index).toBe(1)
    expect(cardAt(13)?.index).toBe(2)
  })
  it('never overlap', () => {
    for (let i = 1; i < CARD_WINDOWS.length; i++) expect(CARD_WINDOWS[i][0]).toBeGreaterThanOrEqual(CARD_WINDOWS[i - 1][1])
  })
  it('the intro shows them as it runs, and they do not stop it', () => {
    const i = new Intro('full')
    const seen: number[] = []
    let lastT = 0
    run(i, DIVE_S + FALL_S, () => {
      if (i.card && seen[seen.length - 1] !== i.card.index) seen.push(i.card.index)
      if (i.phase === 'zoom') {
        expect(i.t).toBeGreaterThanOrEqual(lastT)
        lastT = i.t
      }
    })
    expect(seen).toEqual([0, 1, 2])
  })
})

describe('the full intro', () => {
  it('runs by itself from the drop, through the dive and the fall, to done', () => {
    const i = new Intro('full')
    expect(i.phase).toBe('zoom')
    run(i, 1)
    expect(i.t).toBeCloseTo(1, 1)
    expect(i.pv).toBeGreaterThan(0)
    run(i, DIVE_S - 1 + 0.1)
    expect(i.phase).toBe('fall')
    expect(i.pv).toBe(2)
    run(i, FALL_S / 2)
    expect(i.u).toBeCloseTo(0.5, 1)
    expect(i.done).toBe(false)
    run(i, FALL_S / 2 + 0.2)
    expect(i.done).toBe(true)
    expect(i.skipped).toBe(false)
  })

  it('takes about 23 seconds, and needs nothing from the player', () => {
    expect(DIVE_S + FALL_S).toBeGreaterThan(20)
    expect(DIVE_S + FALL_S).toBeLessThan(26)
  })

  it('a skip ends it at once and says so', () => {
    const i = new Intro('full')
    run(i, 0.5)
    i.skip()
    expect(i.done).toBe(true)
    expect(i.skipped).toBe(true)
    expect(i.card).toBeNull()
  })

  it('can be moved to any second, for a check or a screenshot', () => {
    const i = new Intro('full')
    i.seek(5)
    expect(i.phase).toBe('zoom')
    expect(i.t).toBe(5)
    expect(i.pv).toBeCloseTo(pvAt(5), 12)
    i.seek(DIVE_S + FALL_S / 2)
    expect(i.phase).toBe('fall')
    expect(i.u).toBeCloseTo(0.5, 6)
    expect(i.card).toBeNull()
  })
})

describe('the short intro', () => {
  it('runs by itself the same dive with no cards, and takes 3 seconds', () => {
    const i = new Intro('short')
    expect(i.card).toBeNull()
    run(i, SHORT.zoomS + SHORT.fallS - 0.2)
    expect(i.done).toBe(false)
    run(i, 0.4)
    expect(i.done).toBe(true)
    expect(SHORT.zoomS + SHORT.fallS).toBe(3)
  })

  it('dives through the whole of it, to the atom, in its first half', () => {
    const i = new Intro('short')
    run(i, SHORT.zoomS + 0.05)
    expect(i.phase).toBe('fall')
    expect(i.pv).toBe(2)
  })

  it('a tap skips it', () => {
    const i = new Intro('short')
    run(i, 1)
    i.skip()
    expect(i.done).toBe(true)
  })
})
