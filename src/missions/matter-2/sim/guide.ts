import { ORBITAL_CAPACITY, ORBITAL_IDS, type OrbitalId, type Vec3 } from './atom'
import { ORBITAL_LABEL } from './elements'
import { orbitalAnchors, type Forge, type Kind } from './forge'
import type { FinaleState } from './finale'

/** What the pointer at the edge of the screen points at. */
export type PointAt = { type: 'particle'; kind: Kind } | { type: 'nucleus' } | { type: 'orbital'; id: OrbitalId } | { type: 'exit' }

/** The one line at the top of the screen, and what the soft pointer aims at while it is on show. */
export interface Goal {
  text: string
  point: PointAt | null
}

/** the spots on each orbital Tardi can fly to, built once */
const ANCHORS = Object.fromEntries(ORBITAL_IDS.map((id) => [id, orbitalAnchors(id)])) as Record<OrbitalId, Vec3[]>
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
/** the spot of an orbital nearest a point */
export const nearestAnchor = (id: OrbitalId, from: Vec3): Vec3 => ANCHORS[id].reduce((best, a) => (dist(a, from) < dist(best, from) ? a : best))

const NAME: Record<Kind, string> = { p: 'a proton', n: 'a neutron', e: 'an electron', a: 'an alpha particle' }
/** the short word for each, for the pointer's label */
export const KIND_WORD: Record<Kind, string> = { p: 'proton', n: 'neutron', e: 'electron', a: 'alpha' }
/** how each is caught, said short enough to sit after the goal */
const HOW: Record<Kind, string> = { n: 'touch it', p: 'charge –', a: 'charge –', e: 'charge +' }

/**
 * What the atom wants next, in the order a clean run goes: a neutron before the first proton (a lone proton would bounce), helium's
 * second neutron, then every electron the protons ask for, a neutron when the nucleus is a neutron short, and otherwise an alpha particle.
 * Null once neon is made.
 */
export function nextKind(f: Forge): Kind | null {
  if (f.won) return null
  if (f.protons < 2) return f.neutrons < 1 || f.protons + 1 - f.neutrons > 1 ? 'n' : 'p'
  if (f.neutrons < 2) return 'n'
  if (f.electronCount < f.protons) return 'e'
  if (f.neutrons < f.protons) return 'n'
  return 'a'
}

/** The lowest orbital with room: where an electron belongs, so it does not fall. For the 2p, the one nearest `from` with room. */
export function nextOrbital(f: Forge, from: Vec3 = [0, 0, 0]): OrbitalId | null {
  const open = ORBITAL_IDS.filter((id) => f.electrons[id] < ORBITAL_CAPACITY)
  if (!open.length) return null
  const first = open[0]
  if (first !== 'px' && first !== 'py' && first !== 'pz') return first
  const near = (id: OrbitalId) => dist(nearestAnchor(id, from), from)
  return open.filter((id) => id === 'px' || id === 'py' || id === 'pz').sort((a, b) => near(a) - near(b))[0]
}

/**
 * The goal line, from the state of the atom and of what Tardi holds. `finale` is where the neon finale is (`idle` until neon is made).
 * Text only: no key names (the overlay adds those for the keyboard or the touch screen).
 */
export function goalFor(f: Forge, finale: FinaleState = 'idle'): Goal {
  if (f.won) {
    if (finale === 'open') return { text: 'Neon is made. Fly into the exit', point: { type: 'exit' } }
    if (finale === 'through' || finale === 'done') return { text: '', point: null }
    return { text: 'Neon is made: every orbital is full', point: null }
  }
  const held = f.tardi.carry
  if (held) {
    if (held.kind === 'e') {
      if (f.electronCount >= f.protons) return { text: 'An atom keeps one electron per proton: let it go and add a proton first', point: null }
      const id = nextOrbital(f, f.tardi.pos)
      return { text: `Drop the electron into ${id ? ORBITAL_LABEL[id] : 'an orbital'}`, point: id ? { type: 'orbital', id } : null }
    }
    if (held.kind === 'p' && f.protons + 1 - f.neutrons > 1) return { text: 'A lone proton bounces: let it go and find a neutron first', point: { type: 'particle', kind: 'n' } }
    return { text: 'Bring it to the nucleus', point: { type: 'nucleus' } }
  }
  const k = nextKind(f)
  if (!k) return { text: '', point: null }
  return { text: `Next: find ${NAME[k]} (${HOW[k]})`, point: { type: 'particle', kind: k } }
}

/** Where the pointer aims: the nearest free particle of the kind, the nucleus, the nearest spot of an orbital, or the exit. Null when there is nothing to aim at. */
export function pointerTarget(f: Forge, goal: Goal, exit: Vec3 | null): { pos: Vec3; label: string } | null {
  const at = goal.point, t = f.tardi.pos
  if (!at) return null
  const d = (a: Vec3) => dist(a, t)
  if (at.type === 'nucleus') return { pos: [0, 0, 0], label: 'nucleus' }
  if (at.type === 'exit') return exit ? { pos: exit, label: 'exit' } : null
  if (at.type === 'orbital') return { pos: nearestAnchor(at.id, t), label: ORBITAL_LABEL[at.id] }
  let near: Vec3 | null = null
  for (const p of f.particles) if (p.kind === at.kind && p.state === 'drift' && (!near || d(p.pos) < d(near))) near = p.pos
  return near ? { pos: near, label: KIND_WORD[at.kind] } : null
}
