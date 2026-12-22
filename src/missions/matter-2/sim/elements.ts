import type { OrbitalId } from './atom'

/** The ten elements of the forge, from hydrogen to neon, indexed by atomic number - 1. */
export const ELEMENTS: readonly { symbol: string; name: string }[] = [
  { symbol: 'H', name: 'Hydrogen' },
  { symbol: 'He', name: 'Helium' },
  { symbol: 'Li', name: 'Lithium' },
  { symbol: 'Be', name: 'Beryllium' },
  { symbol: 'B', name: 'Boron' },
  { symbol: 'C', name: 'Carbon' },
  { symbol: 'N', name: 'Nitrogen' },
  { symbol: 'O', name: 'Oxygen' },
  { symbol: 'F', name: 'Fluorine' },
  { symbol: 'Ne', name: 'Neon' },
]

/** What the proton count says the atom is. The element follows the protons and nothing else. */
export const elementOf = (protons: number) => ELEMENTS[Math.min(ELEMENTS.length, Math.max(1, protons)) - 1]

/** The goal: neon-20, 10 protons, 10 neutrons and 10 electrons (1s², 2s², 2p⁶). */
export const GOAL = { protons: 10, neutrons: 10, electrons: 10 }

/** ★★★ for 0 to 2 slips, ★★ for up to 10, ★ for finishing. */
export const starsFor = (slips: number) => (slips <= 2 ? 3 : slips <= 10 ? 2 : 1)

/**
 * The orbitals grouped by energy, lowest first: 1s, then 2s, then the three 2p, which share one energy. An electron
 * released high while a lower level has room falls to the lowest free orbital.
 */
export const LEVELS: readonly (readonly OrbitalId[])[] = [['s1'], ['s2'], ['px', 'py', 'pz']]
export const levelOf = (id: OrbitalId) => LEVELS.findIndex((l) => l.includes(id))

/** The name a player reads: 1s, 2s, 2p. */
export const ORBITAL_LABEL: Record<OrbitalId, string> = { s1: '1s', s2: '2s', px: '2p', py: '2p', pz: '2p' }
