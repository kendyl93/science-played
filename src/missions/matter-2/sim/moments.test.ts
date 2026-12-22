import { describe, expect, it } from 'vitest'
import { ATOM_RADIUS_PM, atomPm, CARD_ELEMENTS, CHIP_ELEMENTS, momentFor, momentKind, nucleusBefore, whyElement } from './moments'
import { ELEMENTS } from './elements'

describe('the real sizes', () => {
  it('has one size for each of the ten elements, hydrogen 106 pm across as in the book', () => {
    expect(ATOM_RADIUS_PM).toHaveLength(ELEMENTS.length)
    expect(atomPm(1)).toBe(106)
  })
  it('uses the published calculated radii, doubled', () => {
    // H 53, He 31, Be 112, C 67, O 48, Ne 38 pm (Clementi, Raimondi, Reinhardt)
    expect([1, 2, 4, 6, 8, 10].map(atomPm)).toEqual([106, 62, 224, 134, 96, 76])
  })
  it('shrinks across the row from lithium to neon, as the protons pull the electrons in', () => {
    for (let z = 3; z < 10; z++) expect(atomPm(z + 1)).toBeLessThan(atomPm(z))
  })
})

describe('which element changes get a card', () => {
  it('shows full cards at He, C and Ne and only a chip at Be and O', () => {
    expect(CARD_ELEMENTS).toEqual([2, 6, 10])
    expect(CHIP_ELEMENTS).toEqual([4, 8])
    expect([2, 4, 6, 8, 10].map(momentKind)).toEqual(['card', 'chip', 'card', 'chip', 'card'])
  })
  it('shows nothing for an element the forge never stops at', () => {
    for (const z of [1, 3, 5, 7, 9]) expect(momentKind(z)).toBeNull()
  })
})

describe('a moment', () => {
  it('writes carbon as 6 protons, mass 12, 134 pm, with its before and after', () => {
    const m = momentFor({ protons: 4, neutrons: 4 }, { protons: 6, neutrons: 6 })
    expect(m).toMatchObject({ z: 6, symbol: 'C', name: 'Carbon', mass: 12, pm: 134 })
    expect(m.from).toEqual({ protons: 4, neutrons: 4 })
    expect(m.to).toEqual({ protons: 6, neutrons: 6 })
    expect(m.prev).toMatchObject({ symbol: 'Be', pm: 224 })
    expect(m.why).toBe('6 protons make it carbon, whatever else changes.')
    expect(m.chip).toBe('C · 6 protons · mass 12 · 134 pm across')
  })
  it('takes the mass from the nucleus as built, not from the element', () => {
    // helium made with one neutron is helium-3
    expect(momentFor({ protons: 1, neutrons: 1 }, { protons: 2, neutrons: 1 }).mass).toBe(3)
    expect(momentFor({ protons: 1, neutrons: 2 }, { protons: 2, neutrons: 2 }).mass).toBe(4)
  })
  it('has the sentence for each element', () => {
    expect(whyElement(2)).toBe('2 protons make it helium, whatever else changes.')
    expect(whyElement(10)).toBe('10 protons make it neon, whatever else changes.')
  })
  it('finds the nucleus before a change from what was placed', () => {
    expect(nucleusBefore({ protons: 2, neutrons: 2 }, 'p')).toEqual({ protons: 1, neutrons: 2 })
    expect(nucleusBefore({ protons: 6, neutrons: 6 }, 'a')).toEqual({ protons: 4, neutrons: 4 })
  })
})
