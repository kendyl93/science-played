import { describe, expect, it } from 'vitest'
import { makeRng } from '../../../look/util'
import { ORBITAL_IDS, type OrbitalId, type Vec3 } from './atom'
import { Forge, orbitalAt, type Kind } from './forge'
import { goalFor, nearestAnchor, nextKind, nextOrbital, pointerTarget } from './guide'

const bare = () => {
  const f = new Forge(makeRng(3))
  f.particles.length = 0
  f.autoSupply = false
  return f
}
const atom = (f: Forge, p: number, n: number, e: Partial<Record<OrbitalId, number>> = {}) => {
  f.protons = p
  f.neutrons = n
  for (const id of ORBITAL_IDS) f.electrons[id] = e[id] ?? 0
}
const hold = (f: Forge, kind: Kind) => {
  const p = f.spawn(kind, f.tardi.pos)
  p.state = 'carried'
  f.tardi.carry = p
  return p
}

describe('what the atom wants next', () => {
  it('a neutron before the first proton, so a lone proton never bounces', () => {
    const f = bare()
    atom(f, 0, 0)
    expect(nextKind(f)).toBe('n')
  })
  it('then the proton, once there is a neutron to hold it', () => {
    const f = bare()
    atom(f, 0, 1)
    expect(nextKind(f)).toBe('p')
  })
  it('hydrogen, with its one electron: a neutron first, then the second proton', () => {
    const f = bare()
    atom(f, 1, 0, { s1: 1 })
    expect(nextKind(f)).toBe('n')
    atom(f, 1, 1, { s1: 1 })
    expect(nextKind(f)).toBe('p')
  })
  it('helium needs two neutrons, then an electron per proton, then a neutron when one short, and otherwise an alpha', () => {
    const f = bare()
    atom(f, 2, 1, { s1: 1 })
    expect(nextKind(f)).toBe('n')
    atom(f, 2, 2, { s1: 1 })
    expect(nextKind(f)).toBe('e')
    atom(f, 2, 2, { s1: 2 })
    expect(nextKind(f)).toBe('a')
    atom(f, 4, 2, { s1: 2, s2: 2 })
    expect(nextKind(f)).toBe('n')
    atom(f, 4, 4, { s1: 2, s2: 2 })
    expect(nextKind(f)).toBe('a')
  })
  it('nothing once neon is made', () => {
    const f = bare()
    f.won = true
    expect(nextKind(f)).toBeNull()
  })
})

describe('where an electron belongs', () => {
  it('the lowest orbital with room', () => {
    const f = bare()
    atom(f, 2, 2, { s1: 1 })
    expect(nextOrbital(f)).toBe('s1')
    atom(f, 2, 2, { s1: 2 })
    expect(nextOrbital(f)).toBe('s2')
  })
  it('for the 2p, the lobe nearest Tardi', () => {
    const f = bare()
    atom(f, 6, 6, { s1: 2, s2: 2 })
    expect(nextOrbital(f, [9, 0, 0])).toBe('px')
    expect(nextOrbital(f, [0, 9, 0])).toBe('py')
    expect(nextOrbital(f, [0, 0, 9])).toBe('pz')
  })
  it('none when every orbital is full', () => {
    const f = bare()
    atom(f, 10, 10, { s1: 2, s2: 2, px: 2, py: 2, pz: 2 })
    expect(nextOrbital(f)).toBeNull()
  })
  it('the spot it points at is inside that orbital', () => {
    for (const id of ORBITAL_IDS) {
      const at = nearestAnchor(id, [0, 0, 0])
      expect(orbitalAt(at)).toBe(id)
    }
  })
})

describe('the goal line', () => {
  it('asks for a neutron first, by touch', () => {
    const f = bare()
    atom(f, 0, 0)
    expect(goalFor(f)).toEqual({ text: 'Next: find a neutron (touch it)', point: { type: 'particle', kind: 'n' } })
  })
  it('says how each kind is caught', () => {
    const f = bare()
    atom(f, 0, 1)
    expect(goalFor(f).text).toBe('Next: find a proton (charge –)')
    atom(f, 2, 2, { s1: 1 })
    expect(goalFor(f).text).toBe('Next: find an electron (charge +)')
    atom(f, 2, 2, { s1: 2 })
    expect(goalFor(f).text).toBe('Next: find an alpha particle (charge –)')
  })
  it('a carried neutron or proton goes to the nucleus', () => {
    const f = bare()
    atom(f, 1, 1, { s1: 1 })
    hold(f, 'p')
    expect(goalFor(f)).toEqual({ text: 'Bring it to the nucleus', point: { type: 'nucleus' } })
    f.tardi.carry = null
    hold(f, 'n')
    expect(goalFor(f).text).toBe('Bring it to the nucleus')
  })
  it('a proton carried with no neutron to hold it is a warning: let it go and find a neutron', () => {
    const f = bare()
    atom(f, 1, 0, { s1: 1 })
    hold(f, 'p')
    expect(goalFor(f)).toEqual({ text: 'A lone proton bounces: let it go and find a neutron first', point: { type: 'particle', kind: 'n' } })
  })
  it('a carried electron goes into the lowest orbital with room', () => {
    const f = bare()
    atom(f, 2, 2, { s1: 1 })
    hold(f, 'e')
    expect(goalFor(f)).toEqual({ text: 'Drop the electron into 1s', point: { type: 'orbital', id: 's1' } })
    f.electrons.s1 = 2
    atom(f, 4, 4, { s1: 2, s2: 1 })
    expect(goalFor(f).text).toBe('Drop the electron into 2s')
  })
  it('an electron the protons have no use for is not to be dropped', () => {
    const f = bare()
    atom(f, 1, 1, { s1: 1 })
    hold(f, 'e')
    expect(goalFor(f)).toEqual({ text: 'An atom keeps one electron per proton: let it go and add a proton first', point: null })
  })
  it('neon made: the glow says so, then the exit is the goal, then the line is empty', () => {
    const f = bare()
    f.won = true
    expect(goalFor(f, 'glow')).toEqual({ text: 'Neon is made: every orbital is full', point: null })
    expect(goalFor(f, 'open')).toEqual({ text: 'Neon is made. Fly into the exit', point: { type: 'exit' } })
    expect(goalFor(f, 'done')).toEqual({ text: '', point: null })
  })
})

describe('the pointer', () => {
  it('aims at the nearest free particle of the kind wanted', () => {
    const f = bare()
    atom(f, 0, 0)
    f.tardi.pos = [10, 0, 0]
    f.spawn('n', [12, 0, 0])
    f.spawn('n', [-12, 0, 0])
    f.spawn('p', [10, 1, 0])
    expect(pointerTarget(f, goalFor(f), null)).toEqual({ pos: [12, 0, 0], label: 'neutron' })
  })
  it('ignores particles that are carried or lost, and has nothing when none is free', () => {
    const f = bare()
    atom(f, 0, 0)
    const lost = f.spawn('n', [12, 0, 0])
    lost.state = 'lost'
    expect(pointerTarget(f, goalFor(f), null)).toBeNull()
  })
  it('the nucleus, the nearest spot of the orbital, and the exit', () => {
    const f = bare()
    atom(f, 1, 1, { s1: 1 })
    hold(f, 'p')
    expect(pointerTarget(f, goalFor(f), null)).toEqual({ pos: [0, 0, 0], label: 'nucleus' })
    f.tardi.carry = null
    atom(f, 2, 2, { s1: 1 })
    hold(f, 'e')
    const t = pointerTarget(f, goalFor(f), null)!
    expect(t.label).toBe('1s')
    expect(orbitalAt(t.pos as Vec3)).toBe('s1')
    f.won = true
    f.tardi.carry = null
    expect(pointerTarget(f, goalFor(f, 'open'), [0, 0, 16])).toEqual({ pos: [0, 0, 16], label: 'exit' })
    expect(pointerTarget(f, goalFor(f, 'open'), null)).toBeNull()
  })
})
