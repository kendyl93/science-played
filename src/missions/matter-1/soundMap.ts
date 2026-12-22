import { semi, type SoundId } from '../../lib/audio'
import { TM } from './sim/argon'
import { gasSpeed, heaterPower, updraftOn } from './sim/heat'
import type { HitKind, SoundEvent } from './sim/host'
import { COL_X0, COL_X1, N } from './sim/level'
import type { MomentId } from './sim/moments'
import type { Sim } from './sim/state'

/** One sound a game event asks for: a cue of the shared kit, a little louder or softer, higher or lower, or a moment late. */
export interface Cue {
  id: SoundId
  gain?: number
  rate?: number
  delay?: number
}

/** semitones from the kalimba's recorded pitch for each state change: the chime climbs as matter gets hotter and falls as it cools */
export const MOMENT_STEPS: Record<MomentId, number> = {
  melting: 0,
  freezing: -7,
  boiling: 4,
  condensing: -5,
  ionizing: 7,
  plasma: 12,
  recombining: -2,
}

/** what each state change sounds like under its chime: ice and drips, glass, steam and bubbles, a soft electric note */
const TEXTURE: Record<MomentId, Cue[]> = {
  melting: [{ id: 'icecrack', gain: 0.9, rate: 0.9 }, { id: 'drip', gain: 1.6, rate: 1.1, delay: 0.2 }],
  freezing: [{ id: 'tinkle', gain: 2, rate: 0.9 }, { id: 'icecrack', gain: 0.6, rate: 1.4, delay: 0.12 }],
  boiling: [{ id: 'whoosh', gain: 0.35, rate: 1.3 }, { id: 'bubble', delay: 0.15 }, { id: 'bubble', gain: 0.8, rate: 1.2, delay: 0.3 }],
  condensing: [{ id: 'mapBack', gain: 0.5, rate: 1 }, { id: 'drip', gain: 1.4, rate: 0.9, delay: 0.2 }],
  ionizing: [{ id: 'zap', gain: 0.8 }, { id: 'tinkle', gain: 2, rate: 0.8, delay: 0.1 }],
  plasma: [{ id: 'zap', gain: 1 }, { id: 'unlockHarp', gain: 0.6, rate: 1.2, delay: 0.1 }],
  recombining: [{ id: 'mapBack', gain: 0.5, rate: 1.4 }, { id: 'tinkle', gain: 2, rate: 0.7, delay: 0.15 }],
}

/** how a hit sounds: a hot atom is a thud, a plasma shock a soft zap under a lighter thud, the freezing trap a thud and an ice crack */
const HIT: Record<HitKind, Cue[]> = {
  atom: [{ id: 'hit' }],
  shock: [{ id: 'zap' }, { id: 'hit', gain: 0.5, delay: 0.04 }],
  trapped: [{ id: 'hit' }, { id: 'icecrack', gain: 0.8, delay: 0.05 }],
}

/** Which sounds a rules event makes. */
export function cuesFor(e: SoundEvent): Cue[] {
  switch (e.type) {
    case 'hit':
      return HIT[e.kind]
    case 'lever':
      return [{ id: !e.on ? 'leverOff' : e.kind === 'heat' ? 'leverHeat' : 'leverCool' }]
    case 'autoOff':
      // the other side's lever drops back: its tock, then the soft no
      return [{ id: 'leverOff', delay: e.delay }, { id: 'locked', gain: 0.8, delay: e.delay + 0.06 }]
    case 'jump':
      return [{ id: 'hop' }]
    case 'curl':
      return [{ id: e.on ? 'tunCurl' : 'tunUncurl' }]
    case 'moment':
      return [{ id: 'cardOpen' }, { id: 'chime', rate: semi(MOMENT_STEPS[e.id]), delay: 0.05 }, ...TEXTURE[e.id]]
    case 'chip':
      return [{ id: 'chimeSoft', rate: semi(MOMENT_STEPS[e.id]) }]
    case 'door':
      return [{ id: 'unlock' }, { id: 'exitOpen', delay: 0.15 }]
    case 'win':
      return [{ id: 'through' }]
  }
}

/** how far Tardi walks between footfalls, game units */
export const STRIDE = 1.1
/** the speed of a fall that is loud enough to land with a sound, game units per second */
export const LAND_SPEED = 6

/** Tardi's feet: a footfall every stride on the ground (alternating files), a soft landing after a real fall. Time is the game's. */
export class Feet {
  private dist = 0
  private left = false
  private wasGround = true
  private lastVy = 0

  /** the cues for this frame; `curled` and `swimming` mute the feet, `won` too */
  frame(s: Sim, dt: number): Cue[] {
    const t = s.tardi
    const out: Cue[] = []
    const walking = t.ground && !t.curl && !t.inLiquid && !s.won
    if (walking) {
      this.dist += Math.abs(t.vx) * dt
      while (this.dist >= STRIDE) {
        this.dist -= STRIDE
        this.left = !this.left
        out.push({ id: this.left ? 'pitter1' : 'pitter2' })
      }
    } else this.dist = Math.min(this.dist, STRIDE * 0.5)
    if (t.ground && !this.wasGround && this.lastVy < -LAND_SPEED && !t.curl && !t.inLiquid) out.push({ id: 'land', gain: Math.min(1.6, -this.lastVy / 10) })
    this.wasGround = t.ground
    this.lastVy = t.vy
    return out
  }

  reset() {
    this.dist = 0
    this.wasGround = true
    this.lastVy = 0
  }
}

/** the steady sounds and the level each should sit at, 0 (silent) to 1 (full), from the sim's state */
export interface Levels {
  /** boiling: bubbles; a quieter rattle while it condenses */
  bubbles: number
  /** the gas: a hiss that grows with how many atoms are gas and how fast */
  steam: number
  /** the rising air over the hot plate, loudest while Tardi rides it curled up */
  wind: number
  /** the plasma: the hum and crackle of the ionised share */
  crackle: number
  /** Tardi in the liquid */
  swim: number
}

const ease = (x: number) => Math.min(1, Math.max(0, x))

/** where the sim stands now, as loop levels (an exact function of its state, so a test can set the state and read them) */
export function levelsFor(s: Sim, x: number): Levels {
  const h = heaterPower(s)
  const t = s.tardi
  const boiling = s.boil > 0 && s.boil < 1 && h !== 0
  const inColumn = t.x > COL_X0 && t.x < COL_X1
  const riding = updraftOn(s) && t.curl && inColumn
  return {
    bubbles: boiling ? (h > 0 ? 1 : 0.5) : 0,
    steam: ease((s.nGas / N) * Math.min(1, gasSpeed(s) / 7)),
    wind: riding ? 1 : updraftOn(s) ? 0.3 : 0,
    crackle: ease(Math.sqrt(x / 0.5)),
    swim: t.inLiquid ? 0.35 + 0.65 * ease(Math.hypot(t.vx, t.vy) / 3.5) : 0,
  }
}

/** the argon at its melting point and the heat moving the crystal: melting (heating) or freezing (cooling) is under way */
export function phaseWork(s: Sim): 'melting' | 'freezing' | null {
  const h = heaterPower(s)
  if (!h || s.T !== TM || s.melt <= 0 || s.melt >= 1) return null
  return h > 0 ? 'melting' : 'freezing'
}

/** how many ice cracks and drips a second while melting, and glassy tinkles while freezing (an average; each frame rolls the dice) */
export const MELT_RATE = { crack: 1.3, drip: 2 }
export const FREEZE_RATE = { tinkle: 2 }

/** The sparse sounds of a phase change in progress: cracking and dripping ice, or crystals forming. `rng` gives 0 to 1; `dt` is real seconds. */
export function workCues(work: 'melting' | 'freezing' | null, dt: number, rng: () => number): Cue[] {
  const out: Cue[] = []
  if (work === 'melting') {
    if (rng() < dt * MELT_RATE.crack) out.push({ id: 'icecrack', gain: 0.5 + rng() * 0.4, rate: 0.8 + rng() * 0.5 })
    if (rng() < dt * MELT_RATE.drip) out.push({ id: 'drip', gain: 0.6 + rng() * 0.8, rate: 0.9 + rng() * 0.6 })
  } else if (work === 'freezing') {
    if (rng() < dt * FREEZE_RATE.tinkle) out.push({ id: 'tinkle', gain: 0.8 + rng() * 0.6, rate: 1.2 + rng() * 0.9 })
  }
  return out
}
