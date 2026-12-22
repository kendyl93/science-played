import { semi, type SoundId } from '../../lib/audio'
import type { BounceKind, ForgeEvent, Kind, Setting } from './sim/forge'
import type { IntroMode, IntroPhase } from './sim/intro'

/** One sound a game event asks for: a cue of the shared kit, a little louder or softer, higher or lower, or a moment late. */
export interface Cue {
  id: SoundId
  gain?: number
  rate?: number
  delay?: number
}

/** what each kind of particle sounds like when Tardi catches it: the proton warm, the neutron dull, the electron small and bright, the alpha deep */
export const CATCH: Record<Kind, SoundId> = { p: 'catchP', n: 'catchN', e: 'catchE', a: 'catchA' }

/** the pitch of a bounce's boing: a repelled proton boings plain, a full orbital lower, a falling electron higher */
export const BOUNCE_RATE: Record<BounceKind, number> = { repel: 1, full: 0.85, fall: 1.2, neutral: 0.75 }

/** Which sounds a rules event makes. `prev` is the setting Tardi had before a `setting` event. */
export function cuesForForge(e: ForgeEvent, prev: Setting): Cue[] {
  switch (e.type) {
    case 'setting':
      if (e.setting === 'tun') return [{ id: 'tunCurl' }]
      if (prev === 'tun') return [{ id: 'tunUncurl' }]
      return [{ id: e.setting === 'minus' ? 'flipMinus' : e.setting === 'plus' ? 'flipPlus' : 'flipOff' }]
    case 'locked':
      return [{ id: 'locked' }]
    case 'grab':
      return [{ id: CATCH[e.kind] }]
    case 'placed':
      return [{ id: e.where === 'nucleus' ? 'stick' : 'settle' }]
    case 'bounce':
      return [{ id: 'boing', rate: BOUNCE_RATE[e.kind] }]
    case 'hit':
      return [{ id: 'hit' }]
    case 'win':
      return [{ id: 'neon' }, { id: 'neonHarp', delay: 0.5 }]
    case 'hint':
      return [{ id: 'hint', gain: 0.6 }]
    default:
      return []
  }
}

/** semitones from the chime's recorded pitch for each element, helium to neon: a pentatonic climb over an octave and a half */
export const ELEMENT_STEPS: Record<number, number> = { 2: -12, 3: -10, 4: -8, 5: -5, 6: -3, 7: 0, 8: 2, 9: 4, 10: 7 }

/** The chime for a new element: it climbs with each one; a card element (He, C, Ne) is full, a chip element (Be, O) is soft; carbon adds a bigger swell. */
export function elementCues(z: number, kind: 'card' | 'chip'): Cue[] {
  const step = ELEMENT_STEPS[z]
  if (step === undefined) return []
  const out: Cue[] = [{ id: kind === 'card' ? 'chime' : 'chimeSoft', rate: semi(step) }]
  if (z === 6) out.push({ id: 'swell', delay: 0.08 })
  return out
}

/** the slice of the intro the sounds follow */
export interface IntroLook {
  mode: IntroMode
  phase: IntroPhase
  /** how far the dive is (0 the drop, 0.437 its skin, 1 a water molecule, 2 the atom) */
  pv: number
  card: number | null
}
/** the dive's skin, where the camera passes through the drop's surface */
export const SKIN_PV = 0.437

/** Which sounds the dive makes as it goes from one frame to the next (`prev` is null on the first frame): the whoosh in, the ripple at the drop's skin, a soft touch for each size card, the burst into the cloud. */
export function introCues(prev: IntroLook | null, next: IntroLook): Cue[] {
  const out: Cue[] = []
  if (next.mode === 'none') return out
  if (!prev) {
    out.push({ id: 'whoosh' })
    return out
  }
  if (prev.phase === 'zoom' && prev.pv < SKIN_PV && next.pv >= SKIN_PV) out.push({ id: 'ripple' })
  if (next.card !== null && next.card !== prev.card) out.push({ id: 'introCard' })
  if (prev.phase === 'zoom' && next.phase === 'fall') out.push({ id: 'burst' }, { id: 'burstThud', delay: 0.15 })
  return out
}

/** how loud the swim is, 0 to 1: it follows Tardi's speed, and a curled tun only drifts */
export function swimLevel(speed: number, topSpeed: number, curled: boolean): number {
  const k = Math.min(1, Math.max(0, speed / topSpeed))
  return Math.pow(k, 1.4) * (curled ? 0.4 : 1)
}

/** how loud the hum is, 0 to 1: it grows as Tardi nears the nucleus, and the neon glow lifts it (the sign) */
export function humLevel(distance: number, glow: number): number {
  const k = Math.min(1, Math.max(0, 1 - (distance - 3) / 8))
  return Math.min(1, k * k * (3 - 2 * k) * 0.6 + glow * 0.5)
}
