import { makeRng, type Rng } from '../../../look/util'
import { LOBE, ORBITAL_CAPACITY, ORBITAL_IDS, ORBITALS, type OrbitalId, type Vec3 } from './atom'
import { elementOf, GOAL, LEVELS, levelOf, starsFor } from './elements'

/** What can float free: a proton, a neutron, an electron, or an alpha particle (2 protons and 2 neutrons stuck together). */
export type Kind = 'p' | 'n' | 'e' | 'a'
/** In units of the proton's charge. Neutrons have none. */
export const CHARGE: Record<Kind, number> = { p: 1, n: 0, e: -1, a: 2 }

/** Tardi's settings, one at a time: the charge flip (off, –, +) and the tun. */
export type Setting = 'off' | 'minus' | 'plus' | 'tun'
/** why a particle was turned away: like charges repel; an orbital holds 2; electrons fill from the nucleus out; one electron per proton */
export type BounceKind = 'repel' | 'full' | 'fall' | 'neutral'
export type HitKind = 'charge' | 'alpha'

/** Tardi's body length in game units (drawn about 1.3 to 1.5 long); the pull is measured in it */
export const TARDI_LEN = 1.4

/** The numbers of play, in game units (the atom's 1s sphere is 2.6 across, a 2p lobe reaches 8.7) and seconds. */
export const FORGE = {
  /** a charged Tardi pulls the opposite charge from this far: 2.5 Tardi-lengths, so a particle has to be found, not waited for */
  PULL_R: 2.5 * TARDI_LEN,
  PULL_SPEED: 5,
  /** touching: a pulled particle or a neutron is caught */
  GRAB_R: 1.05,
  /** a stray alpha this close to an uncurled Tardi is a hit */
  HIT_R: 1.25,
  /** a nucleon released inside this radius joins the nucleus */
  NUC_ZONE: 3.6,
  /** where Tardi stops when it flies to the nucleus */
  NUC_STOP: 2.8,
  /** free particles wander in this shell: the outer electron cloud and the void beyond it, never near the nucleus */
  WANDER_MIN: 9.2,
  WANDER_MAX: 14,
  /** how fast a free particle wanders, and how fast the heavy alphas do */
  WANDER_SPEED: 0.85,
  ALPHA_SPEED: 1.9,
  /** a new particle appears at least this far from Tardi */
  SPAWN_AWAY: 8,
  /** a lost (bounced) particle that drifts past this is gone, and a new one comes */
  OUT_R: 18,
  FLY_SPEED: 7,
  MOVE_SPEED: 7,
  /** Tardi stays inside this */
  MAX_R: 15.5,
  HIT_COOLDOWN: 1.5,
  KICK: 9,
  /** arrival tolerance for a tapped point */
  ARRIVE: 0.35,
}

export interface Particle {
  id: number
  kind: Kind
  pos: Vec3
  vel: Vec3
  /** drifting free; carried by Tardi; or lost (bounced or let go) and leaving */
  state: 'drift' | 'carried' | 'lost'
  /** seconds since it appeared, or since it was lost */
  age: number
  /** caught by Tardi's charge this step */
  pulled: boolean
  /** an alpha that has struck Tardi once does not strike it again on the same crossing */
  struck: boolean
  /** the supply's particles meander through the outer cloud; one a script spawns keeps the velocity it was given */
  wander: boolean
  /** how a lost particle left: pinged away by the nucleus, spun off an orbital, or just drifted off */
  cause: 'repel' | 'spin' | 'away' | null
}

export type Target = { type: 'particle'; id: number } | { type: 'nucleus' } | { type: 'orbital'; id: OrbitalId } | { type: 'point' }
interface Flight {
  target: Target
  pos: Vec3
}

export type ForgeEvent =
  | { type: 'reset' }
  | { type: 'setting'; setting: Setting }
  | { type: 'locked'; wanted: Setting; held: Setting }
  | { type: 'grab'; kind: Kind; at: Vec3 }
  | { type: 'placed'; kind: Kind; where: 'nucleus' | OrbitalId; at: Vec3 }
  /** `to` is where a falling electron ends up, `particle` what was turned away */
  | { type: 'bounce'; kind: BounceKind; particle: Kind; at: Vec3; to?: OrbitalId }
  | { type: 'hit'; kind: HitKind; at: Vec3 }
  | { type: 'element'; protons: number }
  /** a tap that cannot do what it seems to ask */
  | { type: 'hint'; hint: 'pull' | 'busy' | 'wrong-place'; kind: Kind }
  | { type: 'win' }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2])
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
const scale = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k]
const norm = (a: Vec3): Vec3 => {
  const l = len(a)
  return l < 1e-6 ? [1, 0, 0] : scale(a, 1 / l)
}
const lerpTo = (v: Vec3, goal: Vec3, k: number) => {
  v[0] += (goal[0] - v[0]) * k
  v[1] += (goal[1] - v[1]) * k
  v[2] += (goal[2] - v[2]) * k
}
const KINDS: Kind[] = ['p', 'n', 'e', 'a']

/** how well a point sits in an orbital: under 1 is inside it, 0 is dead centre of its dust */
export function orbitalScore(id: OrbitalId, p: Vec3): number {
  if (id === 's1') return Math.abs(len(p) - 2.7) / 1.5
  if (id === 's2') return Math.abs(len(p) - 9.7) / 2.4
  const a = ORBITALS.find((o) => o.id === id)!.axis!
  const along = p[0] * a[0] + p[1] * a[1] + p[2] * a[2]
  const reach = Math.min(LOBE.y1, Math.max(LOBE.y0, Math.abs(along))) * (along < 0 ? -1 : 1)
  return Math.hypot(p[0] - a[0] * reach, p[1] - a[1] * reach, p[2] - a[2] * reach) / 1.6
}

/** The orbital a point is inside, or null for open space. */
export function orbitalAt(p: Vec3): OrbitalId | null {
  let best: OrbitalId | null = null, bs = 1
  for (const id of ORBITAL_IDS) {
    const s = orbitalScore(id, p)
    if (s <= bs) {
      bs = s
      best = id
    }
  }
  return best
}

/** Points on an orbital Tardi can fly to: spread over an s sphere, along each lobe of a p. */
export function orbitalAnchors(id: OrbitalId): Vec3[] {
  if (id === 's1' || id === 's2') {
    const n = id === 's1' ? 90 : 150, r = id === 's1' ? 2.7 : 9.7, g = Math.PI * (3 - Math.sqrt(5))
    return Array.from({ length: n }, (_, i) => {
      const y = 1 - (2 * (i + 0.5)) / n, q = Math.sqrt(1 - y * y), t = g * i
      return [Math.cos(t) * q * r, y * r, Math.sin(t) * q * r] as Vec3
    })
  }
  const a = ORBITALS.find((o) => o.id === id)!.axis!, out: Vec3[] = []
  for (const sg of [1, -1]) for (let k = 0; k < 8; k++) out.push(scale(a, sg * (2.6 + k * 0.8)))
  return out
}

/** Where Tardi starts: beside the +x lobe, a little toward the camera's side. */
export const TARDI_START: Vec3 = [7.2, 2.6, 3.0]

/**
 * The rules of Matter 2, Into the atom, as plain data and numbers: the atom (protons, neutrons, which orbital holds
 * how many electrons), Tardi, the free particles, and the mistakes (bounces, hits) that count as slips. Nothing here
 * touches React or three.js. The game calls `step` every frame; the scene and the overlays read the state and the events.
 */
export class Forge {
  protons = 1
  neutrons = 0
  readonly electrons: Record<OrbitalId, number> = { s1: 1, s2: 0, px: 0, py: 0, pz: 0 }
  readonly tardi = {
    pos: [...TARDI_START] as Vec3,
    vel: [0, 0, 0] as Vec3,
    /** the shove of a hit; fades by itself */
    kick: [0, 0, 0] as Vec3,
    setting: 'off' as Setting,
    hitCd: 0,
    /** 0.35 → 0 after a hit, for the red flash */
    flash: 0,
    carry: null as Particle | null,
    fly: null as Flight | null,
  }
  readonly particles: Particle[] = []
  slips = 0
  bounces = 0
  hits = 0
  won = false
  /** game seconds since the run began */
  clock = 0
  /** the clock when neon was made */
  secs = 0
  /** a push from the keys, in world units (camera-relative; the game fills it in); zero for none */
  move: Vec3 = [0, 0, 0]
  /** false stops the supply (nothing new drifts in, nothing is sent off): for tests that place their own particles */
  autoSupply = true

  private nextId = 1
  private readonly cd: Record<Kind, number> = { p: 0, n: 0, e: 0, a: 0 }
  private readonly listeners = new Set<(e: ForgeEvent) => void>()

  constructor(private readonly rng: Rng = makeRng((Math.random() * 2147483646 + 1) | 0)) {
    this.reset()
  }

  on(cb: (e: ForgeEvent) => void) {
    this.listeners.add(cb)
    return () => void this.listeners.delete(cb)
  }
  private emit(e: ForgeEvent) {
    for (const cb of this.listeners) cb(e)
  }

  // ---- state the overlays read ----
  get electronCount() {
    return ORBITAL_IDS.reduce((n, id) => n + this.electrons[id], 0)
  }
  get element() {
    return elementOf(this.protons)
  }
  get stars() {
    return starsFor(this.slips)
  }
  /** the sign of Tardi's own charge: -1, 0 or +1 */
  get chargeSign() {
    const s = this.tardi.setting
    return s === 'minus' ? -1 : s === 'plus' ? 1 : 0
  }
  /** can a particle of this kind be caught with the current setting, by the pull or by a touch */
  catchable(kind: Kind) {
    return kind === 'n' || this.chargeSign * Math.sign(CHARGE[kind]) < 0
  }

  /** A new run: hydrogen, everything off, Tardi at its start, the first particles already drifting in. */
  reset() {
    this.protons = 1
    this.neutrons = 0
    for (const id of ORBITAL_IDS) this.electrons[id] = id === 's1' ? 1 : 0
    const t = this.tardi
    t.pos = [...TARDI_START]
    t.vel = [0, 0, 0]
    t.kick = [0, 0, 0]
    t.setting = 'off'
    t.hitCd = 0
    t.flash = 0
    t.carry = null
    t.fly = null
    this.particles.length = 0
    this.slips = this.bounces = this.hits = 0
    this.won = false
    this.clock = 0
    this.secs = 0
    this.move = [0, 0, 0]
    for (const k of KINDS) this.cd[k] = 0
    this.emit({ type: 'reset' })
    // what the atom needs is already out in the cloud, some of it in sight of where Tardi starts
    const want = this.targets()
    for (const k of KINDS) for (let i = 0; i < want[k]; i++) this.spawnDrifter(k, [5, 12])
  }

  // ---- what Tardi can be told to do ----

  /** Switch a setting. The charge flip (off, –, +) and the tun lock each other out; returns false when locked. */
  setSetting(s: Setting): boolean {
    const t = this.tardi, cur = t.setting
    if (s === cur) return true
    const charge = (x: Setting) => x === 'minus' || x === 'plus'
    if ((cur === 'tun' && charge(s)) || (charge(cur) && s === 'tun')) {
      this.emit({ type: 'locked', wanted: s, held: cur })
      return false
    }
    t.setting = s
    if (s === 'tun') {
      t.fly = null
      t.kick = [0, 0, 0]
    }
    this.emit({ type: 'setting', setting: s })
    this.checkCarryHit()
    return true
  }

  /** The key or button for one setting: turn it on, or off if it already is. */
  toggle(s: Exclude<Setting, 'off'>): boolean {
    return this.setSetting(this.tardi.setting === s ? 'off' : s)
  }

  /** Fly to a particle. It is caught on arrival only if a touch can (a neutron) or the charge is pulling it. */
  flyToParticle(id: number): boolean {
    const t = this.tardi, p = this.particles.find((q) => q.id === id && q.state === 'drift')
    if (!p || t.setting === 'tun' || this.won) return false
    t.fly = { target: { type: 'particle', id }, pos: [...p.pos] }
    if (t.carry) this.emit({ type: 'hint', hint: 'busy', kind: p.kind })
    else if (!this.catchable(p.kind)) this.emit({ type: 'hint', hint: 'pull', kind: p.kind })
    return true
  }
  /** Fly to the nucleus, stopping at its edge on the side Tardi is on. A carried nucleon is released there. */
  flyToNucleus(): boolean {
    const t = this.tardi
    if (t.setting === 'tun' || this.won) return false
    t.fly = { target: { type: 'nucleus' }, pos: scale(norm(t.pos), FORGE.NUC_STOP) }
    return true
  }
  /** Fly to a point of an orbital. A carried electron is released into it. */
  flyToOrbital(id: OrbitalId, pos: Vec3): boolean {
    const t = this.tardi
    if (t.setting === 'tun' || this.won) return false
    t.fly = { target: { type: 'orbital', id }, pos: [...pos] }
    return true
  }
  /** After the neon win, fly to the exit. The one flight a won run allows (the rules of the forge are over; the finale begins). */
  flyToExit(pos: Vec3): boolean {
    const t = this.tardi
    if (!this.won || t.setting === 'tun') return false
    t.fly = { target: { type: 'point' }, pos: [...pos] }
    return true
  }
  flyToPoint(pos: Vec3): boolean {
    const t = this.tardi
    if (t.setting === 'tun' || this.won) return false
    t.fly = { target: { type: 'point' }, pos: [...pos] }
    return true
  }

  /**
   * Let go of what Tardi carries, where it is: a nucleon inside the nucleus joins it, an electron inside an orbital
   * (`into` names it, from a tap) takes a place there. Anywhere else the particle just drifts free.
   */
  release(into?: OrbitalId): boolean {
    const t = this.tardi, p = t.carry
    if (!p || this.won) return false
    t.carry = null
    p.pulled = false
    if (p.kind === 'e') {
      const id = into ?? orbitalAt(t.pos)
      if (id) this.placeElectron(p, id)
      else this.drop(p)
    } else if (len(t.pos) <= FORGE.NUC_ZONE) this.addToNucleus(p)
    else this.drop(p)
    return true
  }

  // ---- stepping ----

  step(dt: number) {
    const t = this.tardi
    this.clock += dt
    t.hitCd = Math.max(0, t.hitCd - dt)
    t.flash = Math.max(0, t.flash - dt)
    this.moveTardi(dt)
    this.moveParticles(dt)
    if (this.won) return
    this.contacts()
    this.checkCarryHit()
    if (this.autoSupply) this.balance(dt)
  }

  private moveTardi(dt: number) {
    const t = this.tardi
    const des: Vec3 = [0, 0, 0]
    if (t.setting === 'tun') {
      t.fly = null
      lerpTo(t.vel, des, 1 - Math.exp(-8 * dt))
      t.kick = [0, 0, 0]
    } else {
      const ml = len(this.move)
      if (ml > 0.05) {
        t.fly = null
        const k = (FORGE.MOVE_SPEED * Math.min(1, ml)) / ml
        des[0] = this.move[0] * k
        des[1] = this.move[1] * k
        des[2] = this.move[2] * k
      } else if (t.fly) {
        const f = t.fly
        if (f.target.type === 'particle') {
          const id = f.target.id, p = this.particles.find((q) => q.id === id)
          if (!p || p.state !== 'drift') t.fly = null
          else f.pos = [...p.pos]
        }
        if (t.fly) {
          const d = sub(t.fly.pos, t.pos), r = len(d), isP = t.fly.target.type === 'particle'
          if (r < (isP ? 0.45 : FORGE.ARRIVE)) this.arrive()
          else lerpTo(des, scale(d, Math.min(FORGE.FLY_SPEED, 1.5 + r * 1.6) / r), 1)
        }
      }
      lerpTo(t.vel, des, 1 - Math.exp(-7 * dt))
    }
    const fade = Math.exp(-2.2 * dt)
    t.kick = scale(t.kick, fade)
    for (let i = 0; i < 3; i++) t.pos[i] += (t.vel[i] + t.kick[i]) * dt
    const r = len(t.pos)
    if (r > FORGE.MAX_R) t.pos = scale(t.pos, FORGE.MAX_R / r)
  }

  /** Tardi reached the point it was sent to. */
  private arrive() {
    const t = this.tardi, f = t.fly!
    t.fly = null
    const p = t.carry
    if (!p) return
    if (f.target.type === 'nucleus') {
      if (p.kind === 'e') this.emit({ type: 'hint', hint: 'wrong-place', kind: p.kind })
      else this.release()
    } else if (f.target.type === 'orbital') {
      if (p.kind === 'e') this.release(f.target.id)
      else this.emit({ type: 'hint', hint: 'wrong-place', kind: p.kind })
    }
  }

  private moveParticles(dt: number) {
    const t = this.tardi, sign = this.chargeSign
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i]
      p.age += dt
      if (p.state === 'carried') {
        p.pos = [...t.pos]
        continue
      }
      if (p.state === 'lost') {
        // pinged away fast, then a slow drift
        const sp = len(p.vel), k = Math.max(2.2, sp * Math.exp(-1.2 * dt)) / (sp || 1)
        p.vel = scale(p.vel, k)
      } else {
        p.pulled = false
        const d = sub(t.pos, p.pos), r = len(d)
        // the opposite charge is pulled in, from a couple of Tardi-lengths off, while Tardi is not curled and the run is not over
        if (!this.won && sign * Math.sign(CHARGE[p.kind]) < 0 && r < FORGE.PULL_R) {
          p.pulled = true
          // with its hands full, Tardi keeps the particles that come to a stop beside it
          if (!t.carry || r > 2.2) lerpTo(p.vel, scale(d, FORGE.PULL_SPEED / (r || 1)), 1 - Math.exp(-4 * dt))
          else lerpTo(p.vel, [0, 0, 0], 1 - Math.exp(-6 * dt))
        } else if (p.wander) this.meander(p, dt)
      }
      for (let k = 0; k < 3; k++) p.pos[k] += p.vel[k] * dt
      if (len(p.pos) > FORGE.OUT_R || (p.state === 'lost' && p.age > 8)) {
        this.particles.splice(i, 1)
        if (t.fly?.target.type === 'particle' && t.fly.target.id === p.id) t.fly = null
      }
    }
  }

  /**
   * A free particle wanders: its velocity is a slow random walk, its speed settles at its kind's own, and the shell
   * keeps it in the outer cloud and the void beyond (a soft push in from the far edge and out from the near one).
   * Nothing draws it toward the nucleus, so it has to be found.
   */
  private meander(p: Particle, dt: number) {
    const r = this.rng, a = p.kind === 'a', sp0 = a ? FORGE.ALPHA_SPEED : FORGE.WANDER_SPEED
    const g = () => (r.rnd() + r.rnd() + r.rnd() - 1.5) * 2
    const sig = (a ? 0.45 : 0.8) * Math.sqrt(dt)
    for (let k = 0; k < 3; k++) p.vel[k] += g() * sig
    const sp = len(p.vel) || 1e-6, k = 1 - Math.exp(-1.6 * dt)
    for (let i = 0; i < 3; i++) p.vel[i] *= 1 + (sp0 / sp - 1) * k
    const rad = len(p.pos) || 1e-6, hi = FORGE.WANDER_MAX - 1.2, lo = FORGE.WANDER_MIN + 1.2
    const push = rad > hi ? -(rad - hi) * 3.5 : rad < lo ? (lo - rad) * 3.5 : 0
    if (push) for (let i = 0; i < 3; i++) p.vel[i] += (p.pos[i] / rad) * push * dt
  }

  /** touches: a neutron is caught on contact, a pulled particle when it arrives; a stray alpha is a hit */
  private contacts() {
    const t = this.tardi
    if (t.setting === 'tun') return
    for (const p of this.particles) {
      if (p.state !== 'drift') continue
      const d = dist(p.pos, t.pos)
      if (!t.carry && d < FORGE.GRAB_R && (p.kind === 'n' || p.pulled)) {
        p.state = 'carried'
        p.pulled = false
        t.carry = p
        if (t.fly?.target.type === 'particle') t.fly = null
        this.emit({ type: 'grab', kind: p.kind, at: [...t.pos] })
      } else if (p.kind === 'a' && !p.pulled && !p.struck && d < FORGE.HIT_R && t.hitCd <= 0) {
        p.struck = true
        this.hurt('alpha', norm(p.vel))
      }
    }
  }

  /** Carrying a particle with the same sign as Tardi's own charge throws Tardi away, and the power cuts out. */
  private checkCarryHit() {
    const t = this.tardi, p = t.carry
    if (!p || this.won) return
    const s = this.chargeSign
    if (s === 0 || Math.sign(CHARGE[p.kind]) !== s) return
    t.carry = null
    p.state = 'drift'
    p.vel = scale(norm([this.rng.RR(-1, 1), this.rng.RR(-1, 1), this.rng.RR(-1, 1)]), 2.2)
    t.setting = 'off'
    this.emit({ type: 'setting', setting: 'off' })
    this.hurt('charge', norm(t.pos))
  }

  /** a slip that throws Tardi: knockback only, never game over */
  private hurt(kind: HitKind, dir: Vec3) {
    const t = this.tardi
    t.kick = scale(dir, FORGE.KICK)
    t.fly = null
    t.hitCd = FORGE.HIT_COOLDOWN
    t.flash = 0.35
    this.slips++
    this.hits++
    this.emit({ type: 'hit', kind, at: [...t.pos] })
  }

  private bounce(kind: BounceKind, p: Kind, at: Vec3, to?: OrbitalId) {
    this.slips++
    this.bounces++
    this.emit({ type: 'bounce', kind, particle: p, at: [...at], to })
  }

  private drop(p: Particle) {
    p.state = 'drift'
    p.vel = scale(norm([this.rng.RR(-1, 1), this.rng.RR(-1, 1), this.rng.RR(-1, 1)]), 0.8)
  }

  /** turn a particle away: it leaves fast from where it is, outward from the atom */
  private lose(p: Particle, cause: 'repel' | 'spin' | 'away') {
    const out = norm(p.pos)
    p.state = 'lost'
    p.cause = cause
    p.age = 0
    p.pulled = false
    p.vel = scale(norm([out[0] + this.rng.RR(-0.4, 0.4), out[1] + this.rng.RR(-0.4, 0.4), out[2] + this.rng.RR(-0.4, 0.4)]), cause === 'away' ? 2.5 : 9)
  }

  private remove(p: Particle) {
    const i = this.particles.indexOf(p)
    if (i >= 0) this.particles.splice(i, 1)
  }

  private addToNucleus(p: Particle) {
    const at: Vec3 = [...this.tardi.pos], was = this.protons
    if (p.kind === 'p') {
      // two protons side by side repel; a neutron between them holds on. Protons may lead the neutrons by one, no more.
      if (this.protons + 1 - this.neutrons > 1) {
        this.lose(p, 'repel')
        this.bounce('repel', 'p', at)
        return
      }
      this.protons++
    } else if (p.kind === 'n') this.neutrons++
    else {
      this.protons += 2
      this.neutrons += 2
    }
    this.remove(p)
    this.emit({ type: 'placed', kind: p.kind, where: 'nucleus', at })
    if (this.protons !== was) this.emit({ type: 'element', protons: this.protons })
    this.checkWin()
  }

  private placeElectron(p: Particle, id: OrbitalId) {
    const at: Vec3 = [...this.tardi.pos]
    // the atom is neutral: one electron for each proton, no more
    if (this.electronCount >= this.protons) {
      this.lose(p, 'spin')
      this.bounce('neutral', 'e', at)
      return
    }
    if (this.electrons[id] >= ORBITAL_CAPACITY) {
      this.lose(p, 'spin')
      this.bounce('full', 'e', at)
      return
    }
    // a lower energy level with room takes it first: it falls, and gives off light
    const lower = LEVELS.slice(0, levelOf(id)).flat().find((o) => this.electrons[o] < ORBITAL_CAPACITY)
    if (lower) {
      this.electrons[lower]++
      this.remove(p)
      this.bounce('fall', 'e', at, lower)
      this.checkWin()
      return
    }
    this.electrons[id]++
    this.remove(p)
    this.emit({ type: 'placed', kind: 'e', where: id, at })
    this.checkWin()
  }

  private checkWin() {
    if (this.won) return
    if (this.protons === GOAL.protons && this.neutrons === GOAL.neutrons && this.electronCount === GOAL.electrons) {
      this.won = true
      this.secs = this.clock
      const t = this.tardi
      t.fly = null
      // whatever is still drifting in is let go: the atom has what it needs
      for (const p of this.particles) if (p.state === 'drift') this.lose(p, 'away')
      this.emit({ type: 'win' })
    }
  }

  // ---- the supply ----

  /**
   * What the atom still needs, and so how many of each kind to keep in play (free or carried). Never more than it needs
   * of what could not be undone, and always some electrons, which can be turned away. Supply never runs out: a particle
   * that is lost or drifts off is not counted, so a new one comes.
   */
  targets(): Record<Kind, number> {
    if (this.won) return { p: 0, n: 0, e: 0, a: 0 }
    const helium = this.protons >= 2
    const nCap = helium ? this.protons : 2
    return {
      p: helium ? 0 : 2 - this.protons,
      n: Math.min(2, Math.max(0, nCap - this.neutrons)),
      e: 2,
      a: helium ? Math.min(2, Math.floor((GOAL.protons - this.protons) / 2)) : 0,
    }
  }

  private balance(dt: number) {
    const want = this.targets()
    for (const k of KINDS) {
      this.cd[k] = Math.max(0, this.cd[k] - dt)
      const play = this.particles.filter((p) => p.kind === k && p.state !== 'lost')
      if (play.length < want[k] && this.cd[k] <= 0) {
        this.spawnDrifter(k)
        this.cd[k] = 0.7
      } else if (play.length > want[k]) {
        // no longer needed (helium is made: no more lone protons): the farthest one drifts off
        const free = play.filter((p) => p.state === 'drift').sort((a, b) => len(b.pos) - len(a.pos))[0]
        if (free) this.lose(free, 'away')
      }
    }
  }

  /**
   * A new particle in the outer cloud or the void beyond it, wandering. It appears `SPAWN_AWAY` or more from Tardi (or
   * inside `within`, a [near, far] range of distances from Tardi, for the first ones, so some are in sight at the start).
   */
  spawnDrifter(kind: Kind, within?: [number, number]): Particle {
    const r = this.rng, t = this.tardi
    const [near, far] = within ?? [FORGE.SPAWN_AWAY, Infinity]
    let from: Vec3 = [0, 0, 0]
    for (let tries = 0; tries < 40; tries++) {
      from = scale(norm([r.RR(-1, 1), r.RR(-1, 1), r.RR(-1, 1)]), r.RR(FORGE.WANDER_MIN + 0.6, FORGE.WANDER_MAX - 0.6))
      const d = dist(from, t.pos)
      if (d >= near && d <= far) break
    }
    const speed = kind === 'a' ? FORGE.ALPHA_SPEED : FORGE.WANDER_SPEED
    const p = this.spawn(kind, from, scale(norm([r.RR(-1, 1), r.RR(-1, 1), r.RR(-1, 1)]), speed))
    p.wander = true
    return p
  }

  /** put a particle into play: it keeps the velocity it is given (the supply uses `spawnDrifter`, which wanders; tests and scripts use this) */
  spawn(kind: Kind, pos: Vec3, vel: Vec3 = [0, 0, 0]): Particle {
    const p: Particle = { id: this.nextId++, kind, pos: [...pos], vel: [...vel], state: 'drift', age: 0, pulled: false, struck: false, wander: false, cause: null }
    this.particles.push(p)
    return p
  }
}
