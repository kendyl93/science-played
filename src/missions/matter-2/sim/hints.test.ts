import { beforeEach, describe, expect, it } from 'vitest'
import { createSave, type Save } from '../../../lib/save'
import { HINT_IDS, HINT_LIFE, Hints, MOVED_FAR, NEAR_CHARGE, hintKey, pulls, type HintInput } from './hints'

const base: HintInput = { dt: 1 / 60, travel: 0, want: 'n', wantDistance: 20, setting: 'off', carry: null }
const at = (o: Partial<HintInput>): HintInput => ({ ...base, ...o })
let save: Save
beforeEach(() => {
  save = createSave(null)
})

describe('the first-run hints', () => {
  it('there are four, in order: fly, charge, nucleus, orbital', () => {
    expect(HINT_IDS).toEqual(['fly', 'charge', 'nucleus', 'orbital'])
  })

  it('starts with "fly", and only that one', () => {
    const h = new Hints(save)
    h.update(base)
    expect(h.current).toBe('fly')
  })

  it('"fly" is done once Tardi has flown a little, and is then remembered', () => {
    const h = new Hints(save)
    h.update(base)
    h.update(at({ travel: MOVED_FAR - 0.1 }))
    expect(h.current).toBe('fly')
    h.update(at({ travel: MOVED_FAR + 0.1 }))
    expect(h.current).toBeNull()
    expect(save.hasSeen(hintKey('fly'))).toBe(true)
    h.update(at({ travel: 50 }))
    expect(h.current).toBeNull()
  })

  it('"charge" waits for a particle that needs the charge, and is near', () => {
    const h = new Hints(save)
    h.update(at({ travel: 5 }))
    // the next one is a neutron: it is caught by touch, no charge to flip
    h.update(at({ travel: 5, want: 'n', wantDistance: 3 }))
    expect(h.current).toBeNull()
    // a proton, far away
    h.update(at({ travel: 5, want: 'p', wantDistance: NEAR_CHARGE + 5 }))
    expect(h.current).toBeNull()
    // a proton, near, with the wrong charge on
    h.update(at({ travel: 5, want: 'p', wantDistance: NEAR_CHARGE - 1 }))
    expect(h.current).toBe('charge')
  })

  it('"charge" is done once the right charge is on (or the particle is caught)', () => {
    const h = new Hints(save)
    h.update(at({ travel: 5 }))
    h.update(at({ travel: 5, want: 'e', wantDistance: 4 }))
    expect(h.current).toBe('charge')
    h.update(at({ travel: 5, want: 'e', wantDistance: 4, setting: 'minus' }))
    expect(h.current).toBe('charge')
    h.update(at({ travel: 5, want: 'e', wantDistance: 4, setting: 'plus' }))
    expect(h.current).toBeNull()
    expect(h.done).toEqual(['fly', 'charge'])
  })

  it('"nucleus" shows when a proton or neutron is carried, and ends when it is delivered', () => {
    const h = new Hints(save)
    h.update(at({ travel: 5 }))
    h.update(at({ travel: 5, carry: 'n', want: null }))
    expect(h.current).toBe('nucleus')
    h.update(at({ travel: 5, carry: null }))
    expect(h.current).toBeNull()
    expect(save.hasSeen(hintKey('nucleus'))).toBe(true)
  })

  it('"orbital" shows when an electron is carried, and ends when it is dropped', () => {
    const h = new Hints(save)
    h.update(at({ travel: 5 }))
    h.update(at({ travel: 5, carry: 'e', want: null }))
    expect(h.current).toBe('orbital')
    h.update(at({ travel: 5, carry: null }))
    expect(h.current).toBeNull()
  })

  it('one at a time: a second step reached while a hint is up waits', () => {
    const h = new Hints(save)
    h.update(base)
    h.update(at({ carry: 'n', want: null }))
    expect(h.current).toBe('fly')
  })

  it('a hint nobody finishes goes by itself after its life, and counts as seen', () => {
    const h = new Hints(save)
    for (let t = 0; t < HINT_LIFE - 1; t++) h.update(at({ dt: 1 }))
    expect(h.current).toBe('fly')
    h.update(at({ dt: 2 }))
    expect(h.current).toBeNull()
    expect(save.hasSeen(hintKey('fly'))).toBe(true)
  })

  it('dismissing counts as seen', () => {
    const h = new Hints(save)
    h.update(base)
    h.dismiss()
    expect(h.current).toBeNull()
    expect(save.hasSeen(hintKey('fly'))).toBe(true)
  })

  it('what is seen is remembered across games, so a second run shows none of them', () => {
    const first = new Hints(save)
    first.update(base)
    first.dismiss()
    first.update(at({ carry: 'n', want: null }))
    expect(first.current).toBe('nucleus')
    first.dismiss()
    const second = new Hints(save)
    second.update(base)
    expect(second.current).toBeNull()
    second.update(at({ carry: 'n', want: null }))
    expect(second.current).toBeNull()
    second.update(at({ carry: 'e', want: null }))
    expect(second.current).toBe('orbital')
  })

  it('once all four are seen it is finished', () => {
    const h = new Hints(save)
    expect(h.finished).toBe(false)
    for (const id of HINT_IDS) save.markSeen(hintKey(id))
    expect(new Hints(save).finished).toBe(true)
  })

  it('Reset progress clears them, so the next run shows them again', () => {
    const h = new Hints(save)
    h.update(base)
    h.dismiss()
    save.resetProgress()
    const again = new Hints(save)
    again.update(base)
    expect(again.current).toBe('fly')
  })

  it('a restart clears the hint on show without counting it as seen', () => {
    const h = new Hints(save)
    h.update(base)
    expect(h.current).toBe('fly')
    h.reset()
    expect(h.current).toBeNull()
    expect(save.hasSeen(hintKey('fly'))).toBe(false)
    h.update(base)
    expect(h.current).toBe('fly')
  })
})

describe('what a charge pulls', () => {
  it('electrons at +, protons and alphas at –, neutrons by touch', () => {
    expect(pulls('plus', 'e')).toBe(true)
    expect(pulls('minus', 'e')).toBe(false)
    expect(pulls('minus', 'p')).toBe(true)
    expect(pulls('minus', 'a')).toBe(true)
    expect(pulls('plus', 'p')).toBe(false)
    expect(pulls('off', 'n')).toBe(true)
    expect(pulls('off', 'p')).toBe(false)
  })
})
