import { describe, expect, it } from 'vitest'
import { makeRng } from '../../../look/util'
import { CARBON, NUCLEON_R, ORBITALS, ORBITAL_CAPACITY, dustPoint, packNucleus, sampleOrbital, sampleShell, type OrbitalId, type Vec3 } from './atom'

const len = (p: Vec3) => Math.hypot(...p)
const draw = (id: OrbitalId, n: number, f: typeof sampleOrbital = sampleOrbital, seed = 5) => {
  const r = makeRng(seed)
  return Array.from({ length: n }, () => f(id, r))
}

describe('carbon', () => {
  it('has as many electrons as protons, and no full orbital overflows', () => {
    expect(CARBON.electrons).toHaveLength(CARBON.protons)
    for (const o of ORBITALS) expect(CARBON.electrons.filter((e) => e === o.id).length).toBeLessThanOrEqual(ORBITAL_CAPACITY)
  })

  it('fills from the nucleus out: 1s², 2s², then one electron in each of two 2p', () => {
    const count = (id: OrbitalId) => CARBON.electrons.filter((e) => e === id).length
    expect([count('s1'), count('s2'), count('px'), count('py'), count('pz')]).toEqual([2, 2, 1, 1, 0])
  })
})

describe('orbital dust', () => {
  it('is the same for the same seed', () => {
    expect(draw('px', 50)).toEqual(draw('px', 50))
    expect(draw('px', 50)).not.toEqual(draw('px', 50, sampleOrbital, 6))
  })

  it('puts 1s inside 2s: the 2s cloud reaches further out', () => {
    const mean = (ps: Vec3[]) => ps.reduce((a, p) => a + len(p), 0) / ps.length
    expect(mean(draw('s1', 2000))).toBeLessThan(mean(draw('s2', 2000)))
  })

  it('is dense in the middle of an s cloud and thin at the edges', () => {
    // 1s: more specks between 2 and 4 than between 4 and 6
    const rs = draw('s1', 6000).map(len)
    const mid = rs.filter((r) => r >= 2 && r < 4).length, edge = rs.filter((r) => r >= 4 && r <= 6).length
    expect(mid).toBeGreaterThan(edge)
    expect(rs.every((r) => r >= 1.55 && r <= 6)).toBe(true)
  })

  it.each([
    ['px', 0],
    ['py', 1],
    ['pz', 2],
  ] as const)('puts the %s dumbbell along its own axis, both lobes alike', (id, axis) => {
    const ps = draw(id, 4000)
    const along = ps.map((p) => p[axis])
    const sideways = ps.map((p) => Math.hypot(...p.filter((_, k) => k !== axis)))
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
    // far more reach along the axis than across it
    expect(mean(along.map(Math.abs))).toBeGreaterThan(mean(sideways) * 2)
    // a dumbbell: about half the specks in each lobe
    const plus = along.filter((a) => a > 0).length / ps.length
    expect(plus).toBeGreaterThan(0.45)
    expect(plus).toBeLessThan(0.55)
  })

  it('draws the outline of a lobe as a teardrop between 1.9 and 8.7 out, never wider than ~2 units', () => {
    const ps = draw('pz', 3000, sampleShell)
    for (const p of ps) {
      expect(Math.abs(p[2])).toBeGreaterThan(1.9 - 0.6)
      expect(Math.abs(p[2])).toBeLessThan(8.7 + 0.1)
      expect(Math.hypot(p[0], p[1])).toBeLessThan(2.6)
    }
  })

  it('puts most of an orbital s dust on its outline', () => {
    const r = makeRng(9)
    const near = Array.from({ length: 2000 }, () => len(dustPoint('s2', r))).filter((d) => Math.abs(d - 9.7) < 1).length
    expect(near / 2000).toBeGreaterThan(0.7)
  })
})

describe('nucleus', () => {
  const n = packNucleus(makeRng(12), CARBON.protons, CARBON.neutrons)

  it('has 6 protons and 6 neutrons', () => {
    expect(n.pos).toHaveLength(12)
    expect(n.kind.filter((k) => k === 0)).toHaveLength(6)
    expect(n.kind.filter((k) => k === 1)).toHaveLength(6)
  })

  it('packs the nucleons without piling them on one another, and keeps them in a small ball', () => {
    let min = Infinity
    for (let i = 0; i < 12; i++) for (let j = i + 1; j < 12; j++) min = Math.min(min, Math.hypot(n.pos[i][0] - n.pos[j][0], n.pos[i][1] - n.pos[j][1], n.pos[i][2] - n.pos[j][2]))
    expect(min).toBeGreaterThan(NUCLEON_R * 1.5)
    expect(Math.max(...n.pos.map(len))).toBeLessThan(2.5)
  })

  it('mixes the two kinds so both show from every side', () => {
    // every proton touches at least one neutron
    for (let i = 0; i < 12; i++) {
      if (n.kind[i] !== 0) continue
      const touches = n.pos.some((q, j) => n.kind[j] === 1 && Math.hypot(n.pos[i][0] - q[0], n.pos[i][1] - q[1], n.pos[i][2] - q[2]) < NUCLEON_R * 2.6)
      expect(touches).toBe(true)
    }
  })

  it('is the same every time for the same seed', () => {
    expect(packNucleus(makeRng(12), 6, 6)).toEqual(n)
  })

  it('packs other nuclei too (helium: 2 protons, 2 neutrons)', () => {
    const he = packNucleus(makeRng(3), 2, 2)
    expect(he.kind.filter((k) => k === 0)).toHaveLength(2)
    expect(he.pos).toHaveLength(4)
  })
})
