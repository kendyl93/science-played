import { ORBITAL_CAPACITY, ORBITAL_IDS, type OrbitalId, type Vec3 } from './atom'
import { orbitalAnchors, type Forge, type Kind, type Setting } from './forge'

const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/**
 * A scripted player. It plays through the same doors a person does (the charge flip, the tun, tap to fly), one step of
 * the forge at a time, so a unit test or `window.__m2.bot` with `?debug` can forge neon without a screen. It curls
 * into a tun when a stray alpha is about to cross it, so a clean run has no slips.
 */
export class Bot {
  constructor(readonly f: Forge, readonly dt = 1 / 60) {}

  /** a drifting alpha that will pass close to Tardi in the next few seconds, and is not being pulled in */
  threat(): boolean {
    const { pos } = this.f.tardi
    return this.f.particles.some((p) => {
      if (p.kind !== 'a' || p.state !== 'drift' || p.pulled) return false
      const rel: Vec3 = [pos[0] - p.pos[0], pos[1] - p.pos[1], pos[2] - p.pos[2]]
      const vv = p.vel[0] ** 2 + p.vel[1] ** 2 + p.vel[2] ** 2 || 1
      const tau = Math.min(4, Math.max(0, (rel[0] * p.vel[0] + rel[1] * p.vel[1] + rel[2] * p.vel[2]) / vv))
      const at: Vec3 = [p.pos[0] + p.vel[0] * tau, p.pos[1] + p.vel[1] * tau, p.pos[2] + p.vel[2] * tau]
      return dist(at, pos) < 2.6 && dist(p.pos, pos) < 10
    })
  }

  /** one step, holding `want` as the setting unless an alpha is coming (then curled, and uncurled once it has passed) */
  tick(want: Setting) {
    const f = this.f, t = f.tardi
    if (this.threat() && want !== 'minus') {
      if (t.setting !== 'tun') {
        f.setSetting('off')
        f.setSetting('tun')
      }
    } else if (t.setting === 'tun') f.setSetting('off')
    if (t.setting !== 'tun' && t.setting !== want) f.setSetting(want)
    f.step(this.dt)
  }

  /** step until `done`, or `maxSeconds` of game time pass; false on the timeout */
  until(done: () => boolean, want: Setting, maxSeconds = 120, each?: () => void): boolean {
    for (let n = Math.ceil(maxSeconds / this.dt); n > 0; n--) {
      if (done() || this.f.won) return true
      each?.()
      this.tick(want)
    }
    return done()
  }

  /** go and get the nearest free particle of this kind: a neutron by touch, the rest with the charge that pulls them */
  bring(kind: Kind): boolean {
    const f = this.f, t = f.tardi
    const want: Setting = kind === 'n' ? 'off' : kind === 'e' ? 'plus' : 'minus'
    return this.until(() => t.carry?.kind === kind, want, 120, () => {
      if (t.fly || t.setting === 'tun') return
      const near = f.particles.filter((p) => p.kind === kind && p.state === 'drift').sort((a, b) => dist(a.pos, t.pos) - dist(b.pos, t.pos))[0]
      if (near) f.flyToParticle(near.id)
    })
  }

  toNucleus(): boolean {
    const f = this.f, t = f.tardi
    return this.until(() => !t.carry, 'off', 60, () => {
      if (!t.fly && t.setting !== 'tun') f.flyToNucleus()
    })
  }

  toOrbital(id: OrbitalId): boolean {
    const f = this.f, t = f.tardi
    const at = orbitalAnchors(id).sort((a, b) => dist(a, t.pos) - dist(b, t.pos))[0]
    return this.until(() => !t.carry, 'off', 60, () => {
      if (!t.fly && t.setting !== 'tun') f.flyToOrbital(id, at)
    })
  }

  /** the lowest orbital with room: where an electron belongs */
  nextOrbital(): OrbitalId | null {
    return ORBITAL_IDS.find((id) => this.f.electrons[id] < ORBITAL_CAPACITY) ?? null
  }

  /**
   * Forge neon from wherever the atom is: neutrons and a proton to helium (the neutron first, or the proton bounces),
   * then alphas, with every electron placed in the lowest orbital with room. `stop` ends the run early, between deliveries.
   */
  forgeNeon(stop?: (f: Forge) => boolean): boolean {
    const f = this.f, halt = () => f.won || !!stop?.(f)
    const give = (kind: Kind) => this.bring(kind) && this.toNucleus()
    while (!halt() && f.protons < 2) {
      if (f.neutrons < 1 || (f.protons + 1 - f.neutrons > 1)) {
        if (!give('n')) return false
      } else if (!give('p')) return false
    }
    while (!halt() && f.neutrons < 2) if (!give('n')) return false
    while (!halt()) {
      while (!halt() && f.electronCount < f.protons) {
        const id = this.nextOrbital()
        if (!id || !this.bring('e') || !this.toOrbital(id)) return false
      }
      if (halt()) break
      // a neutron short of the protons (helium made with one) is made up by the supply before the next alpha
      if (f.neutrons < f.protons) {
        if (!give('n')) return false
      } else if (!give('a')) return false
    }
    return f.won
  }
}
