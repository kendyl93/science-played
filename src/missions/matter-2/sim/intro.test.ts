import { describe, expect, it } from 'vitest'
import { FALL_S, Intro, introMode, MIN_DWELL, SEGMENT_S, SHORT, STOPS, viewMetersAt, type IntroMode } from './intro'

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
    expect(i.cardStop).toBeNull()
  })
})

describe('the real sizes', () => {
  it('has the three stops: a drop of about 1 mm, H₂O at 0.3 nm, hydrogen at 0.1 nm (106 pm)', () => {
    expect(STOPS.map((s) => s.size)).toEqual(['about 1 mm', 'about 0.3 nm', 'about 0.1 nm'])
    expect(STOPS[0].meters).toBe(1e-3)
    expect(STOPS[1].meters).toBe(3e-10)
    expect(STOPS[2].meters).toBeCloseTo(106e-12, 15)
  })
  it('zooms in: each stop shows less of the world than the one before', () => {
    expect(STOPS[0].view).toBeGreaterThan(STOPS[1].view)
    expect(STOPS[1].view).toBeGreaterThan(STOPS[2].view)
  })
  it('interpolates the view smoothly and in order between the stops', () => {
    expect(viewMetersAt(0)).toBeCloseTo(STOPS[0].view, 12)
    expect(viewMetersAt(1)).toBeCloseTo(STOPS[1].view, 18)
    expect(viewMetersAt(2)).toBeCloseTo(STOPS[2].view, 18)
    let last = Infinity
    for (let p = 0; p <= 2; p += 0.05) {
      const v = viewMetersAt(p)
      expect(v).toBeLessThanOrEqual(last)
      last = v
    }
  })
})

describe('the full intro', () => {
  it('starts holding at the drop with its card, and does not move on its own', () => {
    const i = new Intro('full')
    run(i, 3)
    expect(i.p).toBe(0)
    expect(i.cardStop).toBe(0)
    expect(i.phase).toBe('zoom')
  })

  it('a held button crosses the first segment in its time and holds at the molecule', () => {
    const i = new Intro('full')
    run(i, 1.2) // dwell at the drop, idle: armed
    i.press(true)
    run(i, SEGMENT_S[0] + 0.1)
    i.press(false)
    run(i, 1)
    expect(i.p).toBe(1)
    expect(i.stop).toBe(1)
    expect(i.cardStop).toBe(1)
    expect(i.reached).toEqual([0, 1])
  })

  it('a button still held when the zoom arrives does not carry it past the stop', () => {
    const i = new Intro('full')
    run(i, 1.2)
    i.press(true)
    run(i, SEGMENT_S[0] + 4) // never released
    expect(i.p).toBe(1)
    expect(i.stop).toBe(1)
  })

  it('needs a new gesture after the dwell to go on', () => {
    const i = new Intro('full')
    run(i, 1.2)
    i.press(true)
    run(i, SEGMENT_S[0] + 0.1)
    i.press(false)
    run(i, MIN_DWELL + 0.3)
    i.press(true)
    run(i, 0.5)
    expect(i.stop).toBeNull()
    expect(i.p).toBeGreaterThan(1)
    expect(i.phase).toBe('zoom')
  })

  it('ignores a press that comes before the card has been up for its dwell', () => {
    const i = new Intro('full')
    run(i, 1.2)
    i.press(true)
    run(i, SEGMENT_S[0] + 0.1)
    i.press(false)
    run(i, 0.2)
    i.press(true)
    run(i, 0.3) // 0.5 s since arrival: too soon
    expect(i.stop).toBe(1)
    expect(i.p).toBe(1)
  })

  it('a scroll moves the zoom by its amount, and trackpad inertia does not skip a stop', () => {
    const i = new Intro('full')
    run(i, 1.2)
    // a scroll that would cross the first stop many times over lands on it
    run(i, 2, () => i.nudge(0.1))
    expect(i.p).toBe(1)
    expect(i.stop).toBe(1)
    // the tail of the same scroll keeps arriving: still held
    run(i, 1.5, () => i.nudge(0.1))
    expect(i.stop).toBe(1)
    // after a pause, a new scroll goes on
    run(i, 1)
    run(i, 0.2, () => i.nudge(0.1))
    expect(i.p).toBeGreaterThan(1)
  })

  it('goes through all three stops, then falls, then is done and play can start', () => {
    const i = new Intro('full')
    const go = (secs: number) => {
      run(i, 1.2)
      i.press(true)
      run(i, secs)
      i.press(false)
    }
    go(SEGMENT_S[0] + 0.1)
    go(SEGMENT_S[1] + 0.1)
    expect(i.reached).toEqual([0, 1, 2])
    expect(i.cardStop).toBe(2)
    run(i, 1.2)
    i.press(true)
    run(i, 0.3)
    i.press(false)
    expect(i.phase).toBe('fall')
    run(i, FALL_S / 2)
    expect(i.u).toBeCloseTo(0.5, 1)
    expect(i.done).toBe(false)
    run(i, FALL_S / 2 + 0.2)
    expect(i.done).toBe(true)
    expect(i.skipped).toBe(false)
  })

  it('never zooms back', () => {
    const i = new Intro('full')
    run(i, 1.2)
    i.nudge(-0.1)
    run(i, 0.1)
    expect(i.p).toBeGreaterThanOrEqual(0)
    i.nudge(-5)
    run(i, 0.1)
    expect(i.p).toBeGreaterThanOrEqual(0)
  })

  it('a skip ends it at once and says so', () => {
    const i = new Intro('full')
    run(i, 0.5)
    i.skip()
    expect(i.done).toBe(true)
    expect(i.skipped).toBe(true)
  })
})

describe('the short intro', () => {
  it('runs by itself with no stops and no cards, and takes 3 seconds', () => {
    const i = new Intro('short')
    expect(i.cardStop).toBeNull()
    run(i, SHORT.zoomS + SHORT.fallS - 0.2)
    expect(i.done).toBe(false)
    run(i, 0.4)
    expect(i.done).toBe(true)
    expect(SHORT.zoomS + SHORT.fallS).toBe(3)
  })

  it('a tap skips it', () => {
    const i = new Intro('short')
    run(i, 1)
    i.skip()
    expect(i.done).toBe(true)
  })

  it('does not listen to the button or the wheel', () => {
    const i = new Intro('short')
    i.press(true)
    i.nudge(1)
    run(i, 0.2)
    expect(i.p).toBeLessThan(0.5)
  })
})
