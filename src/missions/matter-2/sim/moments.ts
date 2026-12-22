import { elementOf } from './elements'

/** What a nucleus holds. */
export interface Nucleus {
  protons: number
  neutrons: number
}

/**
 * How big each atom of the forge is, in picometres across (twice the radius).
 * Source: the calculated atomic radii of Clementi, Raimondi and Reinhardt (J. Chem. Phys. 47, 1967), as tabulated in
 * Wikipedia's "Atomic radii of the elements (data page)" and on WebElements: H 53, He 31, Li 167, Be 112, B 87,
 * C 67, N 56, O 48, F 42, Ne 38 pm. Doubled, hydrogen comes to 106 pm across, which is the figure in the book.
 * One source for every element keeps the sizes comparable; other tables (covalent, van der Waals) differ by up to 2x.
 * Indexed by atomic number - 1.
 */
export const ATOM_RADIUS_PM = [53, 31, 167, 112, 87, 67, 56, 48, 42, 38] as const
/** The real size of an atom in pm across. */
export const atomPm = (z: number) => ATOM_RADIUS_PM[Math.min(ATOM_RADIUS_PM.length, Math.max(1, z)) - 1] * 2

/** A full card (the game slows) at these, a chip at the others. H is where the run starts; Li, B, N and F are never stopped at. */
export const CARD_ELEMENTS: readonly number[] = [2, 6, 10]
export const CHIP_ELEMENTS: readonly number[] = [4, 8]
/** what an element change shows: a full card, a chip, or nothing */
export const momentKind = (z: number): 'card' | 'chip' | null => (CARD_ELEMENTS.includes(z) ? 'card' : CHIP_ELEMENTS.includes(z) ? 'chip' : null)

export interface MomentView {
  /** atomic number: the proton count, which names the element */
  z: number
  symbol: string
  name: string
  /** mass number: protons plus neutrons of the nucleus as it was built */
  mass: number
  /** the real size across, in pm, and the size of the element it came from */
  pm: number
  prev: { symbol: string; name: string; pm: number }
  from: Nucleus
  to: Nucleus
  /** one sentence on why */
  why: string
  /** the small chip a minor element change shows */
  chip: string
}

/** "6 protons make it carbon, whatever else changes." */
export const whyElement = (z: number) => `${z} protons make it ${elementOf(z).name.toLowerCase()}, whatever else changes.`

/** The card for the nucleus `from` becoming `to`: the real numbers, the before and after, and the one sentence. */
export function momentFor(from: Nucleus, to: Nucleus): MomentView {
  const el = elementOf(to.protons), was = elementOf(from.protons)
  const mass = to.protons + to.neutrons, pm = atomPm(to.protons)
  return {
    z: to.protons,
    symbol: el.symbol,
    name: el.name,
    mass,
    pm,
    prev: { symbol: was.symbol, name: was.name, pm: atomPm(from.protons) },
    from: { ...from },
    to: { ...to },
    why: whyElement(to.protons),
    chip: `${el.symbol} · ${to.protons} protons · mass ${mass} · ${pm} pm across`,
  }
}

/**
 * The nucleus just before an element change. The forge reports a change after the placement, so the change is undone
 * by what was placed: a proton adds 1 proton, an alpha particle adds 2 protons and 2 neutrons.
 */
export function nucleusBefore(after: Nucleus, placed: 'p' | 'a'): Nucleus {
  return placed === 'a' ? { protons: after.protons - 2, neutrons: after.neutrons - 2 } : { protons: after.protons - 1, neutrons: after.neutrons }
}
