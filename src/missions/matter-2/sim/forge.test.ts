import { describe, expect, it } from 'vitest'
import { makeRng } from '../../../look/util'
import { ORBITAL_IDS, type OrbitalId, type Vec3 } from './atom'
import { Bot } from './bot'
import { ELEMENTS, elementOf, starsFor } from './elements'
import { FORGE, Forge, TARDI_LEN, orbitalAt, orbitalAnchors, orbitalScore, type ForgeEvent, type Kind } from './forge'
import { flyTo, pickAt, type Projector } from './pick'

const DT = 1 / 60
const mk = (seed = 3) => new Forge(makeRng(seed))
/** a forge with an empty field: the rules can be tried one particle at a time */
const bare = (seed = 3) => {
  const f = mk(seed)
  f.particles.length = 0
  f.autoSupply = false
  return f
}
const events = (f: Forge) => {
  const out: ForgeEvent[] = []
  f.on((e) => out.push(e))
  return out
}
/** Tardi, at a point, holding a fresh particle */
const hold = (f: Forge, kind: Kind, at: Vec3 = [2.8, 0, 0]) => {
  const p = f.spawn(kind, at)
  p.state = 'carried'
  f.tardi.carry = p
  f.tardi.pos = [...at]
  return p
}
const run = (f: Forge, secs: number) => {
  for (let i = 0; i < secs / DT; i++) f.step(DT)
}
const atom = (f: Forge, p: number, n: number, e: Partial<Record<OrbitalId, number>> = {}) => {
  f.protons = p
  f.neutrons = n
  for (const id of ORBITAL_IDS) f.electrons[id] = e[id] ?? 0
}
const count = (f: Forge, kind: Kind) => f.particles.filter((p) => p.kind === kind && p.state !== 'lost').length

describe('the atom at the start', () => {
  it('is hydrogen: 1 proton, 1 electron in 1s', () => {
    const f = mk()
    expect([f.protons, f.neutrons, f.electronCount]).toEqual([1, 0, 1])
    expect(f.electrons.s1).toBe(1)
    expect(f.element.symbol).toBe('H')
    expect(f.slips).toBe(0)
    expect(f.stars).toBe(3)
  })

  it('names the element after the proton count, H to Ne', () => {
    expect(ELEMENTS.map((e) => e.symbol)).toEqual(['H', 'He', 'Li', 'Be', 'B', 'C', 'N', 'O', 'F', 'Ne'])
    for (let z = 1; z <= 10; z++) expect(elementOf(z)).toBe(ELEMENTS[z - 1])
    const f = mk()
    f.protons = 6
    expect(f.element.name).toBe('Carbon')
  })

  it('has protons, neutrons and electrons drifting in before helium, and no alphas', () => {
    const f = mk()
    expect(count(f, 'p')).toBe(1)
    expect(count(f, 'n')).toBe(2)
    expect(count(f, 'e')).toBe(2)
    expect(count(f, 'a')).toBe(0)
  })

  it('brings alphas and electrons from helium on, and no more lone protons', () => {
    const f = mk()
    atom(f, 2, 2, { s1: 1 })
    run(f, 12)
    expect(count(f, 'p')).toBe(0)
    expect(count(f, 'a')).toBe(2)
    expect(count(f, 'e')).toBe(2)
    expect(count(f, 'n')).toBe(0)
  })

  it('asks for a neutron after helium made with only one', () => {
    const f = mk()
    atom(f, 2, 1, { s1: 1 })
    run(f, 8)
    expect(count(f, 'n')).toBe(1)
  })

  it('never runs out: a lost particle is replaced', () => {
    const f = mk()
    const p = f.particles.find((q) => q.kind === 'e')!
    f.particles.splice(f.particles.indexOf(p), 1)
    run(f, 3)
    expect(count(f, 'e')).toBe(2)
    // and one that drifts off the edge
    const q = f.particles.find((x) => x.kind === 'e')!
    q.pos = [FORGE.OUT_R + 1, 0, 0]
    q.vel = [1, 0, 0]
    run(f, 3)
    expect(f.particles.includes(q)).toBe(false)
    expect(count(f, 'e')).toBe(2)
  })

  it('the first particles appear 5 to 12 from Tardi, so some are in sight at the start', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const f = mk(seed)
      for (const p of f.particles) {
        const d = Math.hypot(p.pos[0] - f.tardi.pos[0], p.pos[1] - f.tardi.pos[1], p.pos[2] - f.tardi.pos[2])
        expect(d).toBeGreaterThanOrEqual(5 - 1e-9)
        expect(d).toBeLessThanOrEqual(12 + 1e-9)
      }
    }
  })

  it('a new particle appears in the outer cloud and the void beyond, at least SPAWN_AWAY from Tardi', () => {
    const f = mk(9)
    f.particles.length = 0
    for (let i = 0; i < 60; i++) {
      const p = f.spawnDrifter(i % 2 ? 'p' : 'n')
      const r = Math.hypot(...p.pos)
      expect(r).toBeGreaterThanOrEqual(FORGE.WANDER_MIN)
      expect(r).toBeLessThanOrEqual(FORGE.WANDER_MAX)
      expect(Math.hypot(p.pos[0] - f.tardi.pos[0], p.pos[1] - f.tardi.pos[1], p.pos[2] - f.tardi.pos[2])).toBeGreaterThanOrEqual(FORGE.SPAWN_AWAY - 1e-9)
      expect(p.wander).toBe(true)
    }
  })
})

describe('the supply wanders, and has to be found', () => {
  const radius = (p: { pos: Vec3 }) => Math.hypot(...p.pos)

  it('free particles stay in the outer cloud and the void beyond it for two minutes, whatever the seed, and never drift in to the nucleus', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const f = mk(seed)
      f.tardi.pos = [0, 0, FORGE.MAX_R] // out of the way: nothing is pulled
      let lo = Infinity, hi = 0
      for (let i = 0; i < 120 / DT; i++) {
        f.step(DT)
        for (const p of f.particles) if (p.state === 'drift') (lo = Math.min(lo, radius(p)), (hi = Math.max(hi, radius(p))))
      }
      expect(lo).toBeGreaterThan(FORGE.NUC_ZONE + 3)
      expect(lo).toBeGreaterThan(FORGE.WANDER_MIN - 2)
      expect(hi).toBeLessThan(FORGE.WANDER_MAX + 1.5)
    }
  })

  it('does not drift toward the nucleus: the mean radius does not shrink over a minute', () => {
    const f = mk(4)
    f.tardi.pos = [0, 0, FORGE.MAX_R]
    const mean = () => f.particles.filter((p) => p.state === 'drift').reduce((a, p) => a + radius(p), 0) / f.particles.length
    const first = mean()
    run(f, 60)
    expect(mean()).toBeGreaterThan(first - 2)
  })

  it('no camping: Tardi parked at the nucleus pulls nothing in, with either charge, for a minute', () => {
    for (const setting of ['minus', 'plus'] as const) {
      const f = mk(5)
      f.tardi.pos = [FORGE.NUC_STOP, 0, 0]
      f.setSetting(setting)
      for (let i = 0; i < 60 / DT; i++) {
        f.step(DT)
        f.setSetting(setting)
        expect(f.tardi.carry).toBeNull()
        expect(f.particles.some((p) => p.pulled)).toBe(false)
      }
    }
  })

  it('the pull reaches only 2.5 Tardi-lengths', () => {
    expect(FORGE.PULL_R).toBeCloseTo(2.5 * TARDI_LEN, 9)
    expect(FORGE.PULL_R).toBeGreaterThanOrEqual(2 * TARDI_LEN)
    expect(FORGE.PULL_R).toBeLessThanOrEqual(3 * TARDI_LEN)
  })

  it('never dead-ends: whatever the atom still needs is in play within a second, all through a long run of wandering', () => {
    for (let seed = 1; seed <= 5; seed++) {
      const f = mk(seed)
      f.tardi.pos = [0, 0, FORGE.MAX_R]
      const short = { p: 0, n: 0, e: 0, a: 0 }
      let worst = 0
      for (let i = 0; i < 120 / DT; i++) {
        f.step(DT)
        const want = f.targets()
        for (const k of ['p', 'n', 'e', 'a'] as Kind[]) {
          short[k] = count(f, k) < want[k] ? short[k] + DT : 0
          worst = Math.max(worst, short[k])
        }
      }
      expect(worst).toBeLessThan(1)
    }
  })

  it('an alpha wanders faster than the rest', () => {
    const f = bare()
    f.autoSupply = false
    const a = f.spawnDrifter('a'), n = f.spawnDrifter('n')
    f.tardi.pos = [0, 0, FORGE.MAX_R]
    run(f, 5)
    expect(Math.hypot(...a.vel)).toBeGreaterThan(Math.hypot(...n.vel))
  })
})

describe('charge flip and tun', () => {
  it('holds one setting at a time and locks the others out', () => {
    const f = bare()
    const ev = events(f)
    expect(f.setSetting('minus')).toBe(true)
    expect(f.setSetting('tun')).toBe(false)
    expect(ev).toContainEqual({ type: 'locked', wanted: 'tun', held: 'minus' })
    expect(f.tardi.setting).toBe('minus')
    // the charge itself flips straight from – to +
    expect(f.setSetting('plus')).toBe(true)
    expect(f.setSetting('off')).toBe(true)
    expect(f.setSetting('tun')).toBe(true)
    expect(f.setSetting('plus')).toBe(false)
    expect(f.tardi.setting).toBe('tun')
    // a key or button for a setting turns it on, then off
    f.setSetting('off')
    f.toggle('plus')
    expect(f.tardi.setting).toBe('plus')
    f.toggle('plus')
    expect(f.tardi.setting).toBe('off')
  })

  it('at – pulls protons and alphas in range, not electrons or neutrons', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    const ps = (['p', 'a', 'e', 'n'] as Kind[]).map((k) => f.spawn(k, [2.5, 6, 0]))
    f.setSetting('minus')
    run(f, 0.2)
    expect(ps.map((p) => p.pulled)).toEqual([true, true, false, false])
  })

  it('at + pulls electrons only', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    const ps = (['p', 'a', 'e', 'n'] as Kind[]).map((k) => f.spawn(k, [2.5, 6, 0]))
    f.setSetting('plus')
    run(f, 0.2)
    expect(ps.map((p) => p.pulled)).toEqual([false, false, true, false])
  })

  it('pulls only from within range', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    const near = f.spawn('p', [FORGE.PULL_R - 1, 6, 0]), far = f.spawn('p', [FORGE.PULL_R + 2, 6, 0])
    f.setSetting('minus')
    f.step(DT)
    expect([near.pulled, far.pulled]).toEqual([true, false])
  })

  it('catches a pulled particle when it arrives, and then holds just that one', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    const p = f.spawn('p', [3, 6, 0]), q = f.spawn('p', [-3, 6, 0])
    const ev = events(f)
    f.setSetting('minus')
    run(f, 4)
    expect(f.tardi.carry).not.toBeNull()
    expect(ev.filter((e) => e.type === 'grab')).toHaveLength(1)
    const held = f.tardi.carry!, other = held === p ? q : p
    expect(other.state).toBe('drift')
    // the second one is kept close, but is not held
    expect(Math.hypot(...other.pos.map((v, i) => v - f.tardi.pos[i]))).toBeLessThan(3)
  })

  it('catches a neutron by touching it, whatever the charge', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    f.spawn('n', [0.5, 6, 0])
    f.step(DT)
    expect(f.tardi.carry?.kind).toBe('n')
  })

  it('does not catch a proton that is merely touched at charge off', () => {
    const f = bare()
    f.tardi.pos = [0, 6, 0]
    f.spawn('p', [0.4, 6, 0])
    f.step(DT)
    expect(f.tardi.carry).toBeNull()
    expect(f.slips).toBe(0)
  })
})

describe('the nucleus', () => {
  it('takes a neutron, and a proton that has a neutron to buffer it', () => {
    const f = bare()
    const ev = events(f)
    hold(f, 'n')
    expect(f.release()).toBe(true)
    expect(f.neutrons).toBe(1)
    hold(f, 'p')
    f.release()
    expect(f.protons).toBe(2)
    expect(f.slips).toBe(0)
    expect(ev).toContainEqual({ type: 'element', protons: 2 })
    expect(f.element.symbol).toBe('He')
  })

  it('bounces a proton released onto a nucleus with no neutron: it pings away and drifts off', () => {
    const f = mk()
    f.particles.length = 0
    const ev = events(f)
    const p = hold(f, 'p')
    f.release()
    expect(f.protons).toBe(1)
    expect(p.state).toBe('lost')
    expect(p.cause).toBe('repel')
    expect(f.slips).toBe(1)
    expect(ev.some((e) => e.type === 'bounce' && e.kind === 'repel' && e.particle === 'p')).toBe(true)
    // it leaves, and a new one comes
    run(f, 8)
    expect(f.particles.includes(p)).toBe(false)
    expect(count(f, 'p')).toBe(1)
  })

  it('bounces a proton when protons would outnumber neutrons by more than one', () => {
    const f = bare()
    atom(f, 2, 0, { s1: 1 })
    hold(f, 'p')
    f.release()
    expect(f.protons).toBe(2)
    expect(f.slips).toBe(1)
    atom(f, 2, 2, { s1: 1 })
    f.slips = 0
    hold(f, 'p')
    f.release()
    expect(f.protons).toBe(3)
    expect(f.slips).toBe(0)
  })

  it('always sticks an alpha: two protons and two neutrons at once', () => {
    const f = bare()
    atom(f, 2, 2, { s1: 2 })
    hold(f, 'a')
    f.release()
    expect([f.protons, f.neutrons]).toEqual([4, 4])
    expect(f.element.symbol).toBe('Be')
    // even onto a bare proton
    const g = bare()
    hold(g, 'a')
    g.release()
    expect([g.protons, g.neutrons]).toEqual([3, 2])
    expect(g.slips).toBe(0)
  })

  it('lets a nucleon go free when released away from the nucleus', () => {
    const f = bare()
    hold(f, 'p', [8, 0, 0])
    f.release()
    expect(f.protons).toBe(1)
    expect(f.slips).toBe(0)
    expect(f.particles[0].state).toBe('drift')
    expect(f.tardi.carry).toBeNull()
  })
})

describe('the orbitals', () => {
  it('finds the orbital a point is in', () => {
    expect(orbitalAt([2.6, 1.3, 0.4])).toBe('s1')
    expect(orbitalAt([5, 0, 0])).toBe('px')
    expect(orbitalAt([0, -6, 0.3])).toBe('py')
    expect(orbitalAt([0.2, 0, 7])).toBe('pz')
    expect(orbitalAt([0, 0, 0])).toBeNull()
    expect(orbitalAt([14, 0, 0])).toBeNull()
    // the 2s sphere, away from the lobes
    expect(orbitalAt([6.8, 6.8, 0.1])).toBe('s2')
    expect(orbitalAt([0, 0, 25])).toBeNull()
  })

  it('has a way to every orbital: each anchor point is in its own orbital', () => {
    for (const id of ORBITAL_IDS)
      for (const a of orbitalAnchors(id)) {
        expect(orbitalScore(id, a)).toBeLessThan(0.01)
      }
  })

  it('takes an electron into 1s, up to two, and spins a third one off', () => {
    const f = bare()
    atom(f, 3, 3, { s1: 1 })
    const ev = events(f)
    hold(f, 'e', [2.7, 0.3, 1.9])
    f.release()
    expect(f.electrons.s1).toBe(2)
    expect(f.slips).toBe(0)
    const p = hold(f, 'e', [2.7, 0.3, 1.9])
    f.release()
    expect(f.electrons.s1).toBe(2)
    expect(p.state).toBe('lost')
    expect(p.cause).toBe('spin')
    expect(f.slips).toBe(1)
    expect(ev.some((e) => e.type === 'bounce' && e.kind === 'full')).toBe(true)
  })

  it('makes an electron released high fall to the lowest orbital with room, with a flash', () => {
    const f = bare()
    atom(f, 4, 4, { s1: 1 })
    const ev = events(f)
    hold(f, 'e', [9.7, 0.4, 0.1])
    f.release()
    // into 2s while 1s has room: it falls to 1s
    expect(f.electrons).toMatchObject({ s1: 2, s2: 0 })
    expect(f.slips).toBe(1)
    expect(ev.find((e) => e.type === 'bounce')).toMatchObject({ kind: 'fall', to: 's1', particle: 'e' })
    // and from a 2p, with 1s full and 2s free, to 2s
    hold(f, 'e', [5, 0, 0])
    f.release()
    expect(f.electrons).toMatchObject({ s1: 2, s2: 1, px: 0 })
    expect(f.slips).toBe(2)
  })

  it('fills 2s then the three 2p, two each, the 2p alike', () => {
    const f = bare()
    atom(f, 10, 10, { s1: 2, s2: 2 })
    for (const [at, id] of [[[0, 5, 0], 'py'], [[0, 5, 0], 'py'], [[5, 0, 0], 'px'], [[0, 0, 5], 'pz']] as [Vec3, OrbitalId][]) {
      hold(f, 'e', at)
      f.release()
      // the 2p share one energy: nothing falls between them
      expect(f.electrons[id]).toBeGreaterThan(0)
    }
    expect(f.slips).toBe(0)
    expect(f.electrons).toEqual({ s1: 2, s2: 2, px: 1, py: 2, pz: 1 })
    // a full 2p spins a third one off, though another has room
    hold(f, 'e', [0, 5, 0])
    f.release()
    expect(f.slips).toBe(1)
    expect(f.electronCount).toBe(8)
  })

  it('rejects an electron past one for each proton, as a bounce', () => {
    const f = bare()
    const ev = events(f)
    const p = hold(f, 'e', [2.7, 0.3, 1.9])
    f.release()
    expect(f.electronCount).toBe(1)
    expect(p.state).toBe('lost')
    expect(f.slips).toBe(1)
    expect(ev.some((e) => e.type === 'bounce' && e.kind === 'neutral')).toBe(true)
  })

  it('lets an electron go free in open space', () => {
    const f = bare()
    atom(f, 4, 4, { s1: 2 })
    hold(f, 'e', [14, 0, 0])
    f.release()
    expect(f.electronCount).toBe(2)
    expect(f.slips).toBe(0)
  })
})

describe('hits', () => {
  it('throws Tardi away for carrying a proton at +, and cuts the charge', () => {
    const f = bare()
    f.tardi.pos = [6, 2, 0]
    const ev = events(f)
    const p = hold(f, 'p', [6, 2, 0])
    expect(f.setSetting('plus')).toBe(true)
    expect(f.tardi.carry).toBeNull()
    expect(p.state).toBe('drift')
    expect(f.tardi.setting).toBe('off')
    expect(f.slips).toBe(1)
    expect(f.hits).toBe(1)
    expect(ev).toContainEqual({ type: 'hit', kind: 'charge', at: [6, 2, 0] })
    const x0 = f.tardi.pos[0]
    run(f, 0.5)
    // thrown outward, away from the nucleus
    expect(f.tardi.pos[0]).toBeGreaterThan(x0 + 1)
    expect(f.tardi.flash).toBeGreaterThanOrEqual(0)
  })

  it('throws Tardi away for carrying an electron at –, and an alpha at +', () => {
    const f = bare()
    hold(f, 'e')
    f.setSetting('minus')
    expect(f.hits).toBe(1)
    hold(f, 'a')
    f.setSetting('plus')
    expect(f.hits).toBe(2)
    expect(f.slips).toBe(2)
  })

  it('never hits for carrying a neutron, or a particle of the other charge', () => {
    const f = bare()
    hold(f, 'n')
    f.setSetting('minus')
    f.setSetting('plus')
    hold(f, 'e')
    f.setSetting('plus')
    f.setSetting('off')
    hold(f, 'p')
    f.setSetting('minus')
    expect(f.hits).toBe(0)
  })

  it('hits Tardi when a stray alpha crosses it, unless Tardi is curled in a tun', () => {
    const f = bare()
    f.tardi.pos = [6, 2, 0]
    const ev = events(f)
    f.spawn('a', [9, 2, 0], [-2.5, 0, 0])
    run(f, 1.5)
    expect(f.hits).toBe(1)
    expect(f.slips).toBe(1)
    expect(ev.some((e) => e.type === 'hit' && e.kind === 'alpha')).toBe(true)
    // thrown along where the alpha was heading, a knockback and nothing more
    expect(f.tardi.pos[0]).toBeLessThan(6 - 1)

    const g = bare()
    g.tardi.pos = [6, 2, 0]
    g.setSetting('tun')
    g.spawn('a', [9, 2, 0], [-2.5, 0, 0])
    run(g, 2)
    expect(g.hits).toBe(0)
    expect(g.slips).toBe(0)
  })

  it('does not count one crossing twice', () => {
    const f = bare()
    f.tardi.pos = [6, 2, 0]
    f.spawn('a', [8, 2, 0], [-1.2, 0, 0])
    run(f, 6)
    expect(f.hits).toBe(1)
  })

  it('catches an alpha at – instead of being hit by it', () => {
    const f = bare()
    f.tardi.pos = [6, 2, 0]
    f.setSetting('minus')
    f.spawn('a', [9, 2, 0], [-2.5, 0, 0])
    run(f, 2)
    expect(f.hits).toBe(0)
    expect(f.tardi.carry?.kind).toBe('a')
  })
})

describe('the tun', () => {
  it('curls up: no moving, no flying, no catching', () => {
    const f = bare()
    f.setSetting('tun')
    const before: Vec3 = [...f.tardi.pos]
    f.move = [1, 0, 0]
    f.spawn('n', [before[0] + 0.3, before[1], before[2]])
    expect(f.flyToPoint([0, 0, 0])).toBe(false)
    run(f, 1)
    expect(f.tardi.pos).toEqual(before)
    expect(f.tardi.carry).toBeNull()
  })

  it('stops a flight in progress', () => {
    const f = bare()
    f.flyToPoint([0, 6, 0])
    run(f, 0.3)
    f.setSetting('tun')
    const p: Vec3 = [...f.tardi.pos]
    run(f, 1)
    expect(Math.hypot(...f.tardi.pos.map((v, i) => v - p[i]))).toBeLessThan(1.2)
  })
})

describe('tap to fly', () => {
  it('flies to a point, and a push from the keys takes over', () => {
    const f = bare()
    f.flyToPoint([0, 6, 3])
    run(f, 3)
    expect(Math.hypot(...f.tardi.pos.map((v, i) => v - [0, 6, 3][i]))).toBeLessThan(0.5)
    f.flyToPoint([0, -6, 3])
    f.move = [1, 0, 0]
    run(f, 0.5)
    expect(f.tardi.fly).toBeNull()
    expect(f.tardi.pos[0]).toBeGreaterThan(2)
  })

  it('flies to a neutron and catches it', () => {
    const f = bare()
    const n = f.spawn('n', [-5, 3, 2], [0.2, 0, 0])
    expect(f.flyToParticle(n.id)).toBe(true)
    run(f, 4)
    expect(f.tardi.carry).toBe(n)
  })

  it('says so when a tap on a proton cannot catch it at the current charge', () => {
    const f = bare()
    const ev = events(f)
    const p = f.spawn('p', [-5, 3, 2])
    f.flyToParticle(p.id)
    expect(ev).toContainEqual({ type: 'hint', hint: 'pull', kind: 'p' })
    f.setSetting('minus')
    ev.length = 0
    f.flyToParticle(p.id)
    expect(ev).toEqual([])
  })

  it('carries a nucleon to the nucleus and lets it go on arrival', () => {
    const f = bare()
    hold(f, 'n', [7, 2, 3])
    expect(f.flyToNucleus()).toBe(true)
    run(f, 4)
    expect(f.neutrons).toBe(1)
    expect(f.tardi.carry).toBeNull()
    expect(Math.hypot(...f.tardi.pos)).toBeCloseTo(FORGE.NUC_STOP, 0)
  })

  it('carries an electron to a tapped orbital and lets it go there', () => {
    const f = bare()
    atom(f, 5, 5, { s1: 2, s2: 2 })
    hold(f, 'e', [7, 2, 3])
    expect(f.flyToOrbital('px', [6.6, 0, 0])).toBe(true)
    run(f, 4)
    expect(f.electrons.px).toBe(1)
    expect(f.tardi.carry).toBeNull()
    expect(f.slips).toBe(0)
  })

  it('does not drop an electron at the nucleus, or a nucleon into an orbital', () => {
    const f = bare()
    const ev = events(f)
    hold(f, 'e', [7, 2, 3])
    f.flyToNucleus()
    run(f, 4)
    expect(f.tardi.carry?.kind).toBe('e')
    expect(ev.some((e) => e.type === 'hint' && e.hint === 'wrong-place')).toBe(true)
    const g = bare()
    hold(g, 'n', [7, 2, 3])
    g.flyToOrbital('px', [6.6, 0, 0])
    run(g, 4)
    expect(g.tardi.carry?.kind).toBe('n')
    expect(g.neutrons).toBe(0)
  })

  it('can release by itself, where Tardi is', () => {
    const f = bare()
    hold(f, 'n', [2.8, 0, 0])
    expect(f.release()).toBe(true)
    expect(f.release()).toBe(false)
    expect(f.neutrons).toBe(1)
  })
})

describe('stars', () => {
  it('gives three stars for 0 to 2 slips, two for up to 10, one for finishing', () => {
    expect([0, 1, 2, 3, 10, 11, 40].map(starsFor)).toEqual([3, 3, 3, 2, 2, 1, 1])
  })
})

describe('a whole run', () => {
  it('forges neon, played through the controls, with no slips and three stars', () => {
    const f = mk(11)
    const ev = events(f)
    const bot = new Bot(f)
    expect(bot.forgeNeon()).toBe(true)
    expect(f.won).toBe(true)
    expect([f.protons, f.neutrons, f.electronCount]).toEqual([10, 10, 10])
    expect(f.electrons).toEqual({ s1: 2, s2: 2, px: 2, py: 2, pz: 2 })
    expect(f.element.symbol).toBe('Ne')
    expect(f.slips).toBe(0)
    expect(f.stars).toBe(3)
    expect(ev.filter((e) => e.type === 'element').map((e) => (e as { protons: number }).protons)).toEqual([2, 4, 6, 8, 10])
    expect(ev.filter((e) => e.type === 'win')).toHaveLength(1)
    expect(f.secs).toBeGreaterThan(30)
  })

  it('wins with no slips whatever the seed', () => {
    for (const seed of [1, 2, 5, 8, 21]) {
      const f = mk(seed)
      expect(new Bot(f).forgeNeon()).toBe(true)
      expect(f.slips).toBe(0)
    }
  })

  it('stops handing out particles once it is won', () => {
    const f = mk(4)
    new Bot(f).forgeNeon()
    run(f, 25)
    expect(f.particles.filter((p) => p.state !== 'lost')).toHaveLength(0)
  })

  it('counts every deliberate bounce and hit as a slip', () => {
    const f = mk(6)
    const bot = new Bot(f)
    const log: string[] = []
    f.on((e) => {
      if (e.type === 'bounce') log.push('bounce:' + e.kind)
      if (e.type === 'hit') log.push('hit:' + e.kind)
    })
    // 1. a proton onto a bare proton: like charges repel
    expect(bot.bring('p')).toBe(true)
    bot.toNucleus()
    expect(f.slips).toBe(1)
    // 2. an electron into a neutral atom
    expect(bot.bring('e')).toBe(true)
    bot.toOrbital('s1')
    expect(f.slips).toBe(2)
    expect(f.stars).toBe(3)
    // the way it should go: neutron, proton, neutron: helium
    for (const k of ['n', 'p', 'n'] as Kind[]) {
      bot.bring(k)
      bot.toNucleus()
    }
    expect(f.element.symbol).toBe('He')
    expect(f.slips).toBe(2)
    // 3. an electron into 2s while 1s has room: it falls
    bot.bring('e')
    bot.toOrbital('s2')
    expect(f.electrons).toMatchObject({ s1: 2, s2: 0 })
    expect(f.slips).toBe(3)
    expect(f.stars).toBe(2)
    // 4. carry an alpha, then flip to +: thrown away
    bot.bring('a')
    f.setSetting('off')
    f.setSetting('plus')
    expect(f.hits).toBe(1)
    expect(f.slips).toBe(4)
    // 5. a stray alpha crosses Tardi while it is not curled
    f.autoSupply = false
    run(f, 2)
    f.particles.length = 0
    f.tardi.hitCd = 0
    const [x, y, z] = f.tardi.pos
    f.spawn('a', [x + 3, y, z], [-2.5, 0, 0])
    run(f, 1.5)
    expect(f.hits).toBe(2)
    expect(f.slips).toBe(5)
    expect(log).toEqual(['bounce:repel', 'bounce:neutral', 'bounce:fall', 'hit:charge', 'hit:alpha'])
    expect(f.bounces).toBe(3)
    expect(f.stars).toBe(2)
  })

  it('drops to one star after ten slips and still finishes', () => {
    const f = mk(7)
    const bot = new Bot(f)
    for (let i = 0; i < 11; i++) {
      hold(f, 'p', [2.8, 0, 0])
      f.release()
    }
    expect(f.slips).toBe(11)
    expect(f.stars).toBe(1)
    expect(bot.forgeNeon()).toBe(true)
    expect(f.stars).toBe(1)
  })
})

describe('a monkey at the controls', () => {
  it('never breaks the atom, and can always still win', () => {
    for (const seed of [1, 2, 3, 4]) {
      const f = mk(seed)
      const r = makeRng(seed + 100)
      const pick = <T,>(xs: T[]) => xs[(r.rnd() * xs.length) | 0]
      for (let i = 0; i < 4000; i++) {
        const roll = r.rnd()
        if (roll < 0.05) f.toggle(pick(['minus', 'plus', 'tun'] as const))
        else if (roll < 0.1) f.release()
        else if (roll < 0.16) f.flyToNucleus()
        else if (roll < 0.22) f.flyToOrbital(pick(ORBITAL_IDS), pick(orbitalAnchors('px')))
        else if (roll < 0.3) {
          const near = pick(f.particles)
          if (near) f.flyToParticle(near.id)
        }
        f.step(1 / 20)
        // what must always hold
        expect(f.protons).toBeLessThanOrEqual(10)
        if (f.protons >= 2) expect(f.neutrons).toBeLessThanOrEqual(f.protons)
        else expect(f.neutrons).toBeLessThanOrEqual(2)
        expect(f.electronCount).toBeLessThanOrEqual(f.protons)
        for (const id of ORBITAL_IDS) expect(f.electrons[id]).toBeLessThanOrEqual(2)
        expect(f.slips).toBe(f.bounces + f.hits)
        expect(f.particles.filter((p) => p.state === 'carried').length).toBe(f.tardi.carry ? 1 : 0)
        if (f.protons >= 2) expect(f.protons % 2).toBe(0)
      }
      // finish it from wherever it ended up
      f.setSetting('off')
      f.tardi.carry && f.release()
      expect(new Bot(f).forgeNeon()).toBe(true)
    }
  })
})

describe('tapping', () => {
  // a camera looking down -z from far away: world x, y to screen, z to depth
  const project: Projector = (p) => [400 + p[0] * 20, 300 - p[1] * 20, 50 - p[2]]

  it('picks a free particle first', () => {
    const f = bare()
    const p = f.spawn('p', [5, 0, 0])
    expect(pickAt(f, project, 400 + 5 * 20 + 10, 300)).toEqual({ type: 'particle', id: p.id })
  })

  it('picks the nucleus at its centre, and not a lost particle', () => {
    const f = bare()
    const p = f.spawn('p', [0, 0, 0])
    p.state = 'lost'
    expect(pickAt(f, project, 402, 301)).toEqual({ type: 'nucleus' })
  })

  it('picks an orbital, the point of it nearest the camera', () => {
    const f = bare()
    const pick = pickAt(f, project, 400 + 9.7 * 20, 300)
    expect(pick).toMatchObject({ type: 'orbital', id: 's2' })
    // the 2p lobe along x, half way out
    const lobe = pickAt(f, project, 400 + 5.8 * 20, 300 + 2)
    expect(lobe).toMatchObject({ type: 'orbital', id: 'px' })
    // for the 2s sphere the point on its near side wins over the far side
    const s2 = pickAt(f, project, 400 + 5 * 20, 300 - 8 * 20)
    expect(s2).toMatchObject({ type: 'orbital', id: 's2' })
    if (s2?.type === 'orbital') expect(s2.pos[2]).toBeGreaterThanOrEqual(0)
  })

  it('picks nothing in empty space, and flying there does nothing', () => {
    const f = bare()
    const pick = pickAt(f, project, 20, 20)
    expect(pick).toBeNull()
    expect(flyTo(f, pick)).toBe(false)
  })

  it('sends Tardi where the tap pointed', () => {
    const f = bare()
    const p = f.spawn('n', [-5, 3, 2])
    expect(flyTo(f, pickAt(f, project, 400 - 5 * 20, 300 - 3 * 20))).toBe(true)
    run(f, 4)
    expect(f.tardi.carry).toBe(p)
    expect(flyTo(f, pickAt(f, project, 400, 300))).toBe(true)
    run(f, 4)
    expect(f.neutrons).toBe(1)
  })
})

describe('tapping, with a camera to cast a ray from', () => {
  // a camera 30 units off along +z, looking at the nucleus
  const project: Projector = (p) => [400 + p[0] * 20, 300 - p[1] * 20, 30 - p[2]]
  const cast = (sx: number, sy: number) => ({ o: [(sx - 400) / 20, -(sy - 300) / 20, 30] as Vec3, d: [0, 0, -1] as Vec3 })

  it('the whole of an orbital is tappable, not only its anchors', () => {
    const f = bare()
    // a point inside the 2s shell, far from any anchor's screen spot
    const pick = pickAt(f, project, 400 + 7.1 * 20, 300 + 6.6 * 20, 34, cast)
    expect(pick).toMatchObject({ type: 'orbital' })
    if (pick?.type === 'orbital') expect(orbitalAt(pick.pos)).not.toBeNull()
  })

  it('a particle still wins over an orbital, and the nucleus over an orbital', () => {
    const f = bare()
    const p = f.spawn('n', [9.7, 0, 0])
    expect(pickAt(f, project, 400 + 9.7 * 20, 300, 34, cast)).toEqual({ type: 'particle', id: p.id })
    p.state = 'lost'
    expect(pickAt(f, project, 401, 301, 34, cast)).toEqual({ type: 'nucleus' })
  })

  it('empty space far from every orbital is still nothing', () => {
    const f = bare()
    expect(pickAt(f, project, 400 + 17 * 20, 300 - 17 * 20, 34, cast)).toBeNull()
  })
})
