import type { MomentId } from './moments'
import type { Lever } from './state'

/** why Tardi was hurt: a hot gas atom, a plasma shock, or the liquid freezing round it */
export type HitKind = 'atom' | 'shock' | 'trapped'

/** Something that happened in the rules and may deserve a sound. The sim reports it; `soundMap.ts` decides what it sounds like. */
export type SoundEvent =
  | { type: 'hit'; kind: HitKind }
  | { type: 'lever'; kind: Lever['kind']; on: boolean }
  /** a lever was switched off by the other side (heating and cooling never run together); the sound lands `delay` seconds later */
  | { type: 'autoOff'; delay: number }
  | { type: 'jump' }
  | { type: 'curl'; on: boolean }
  | { type: 'moment'; id: MomentId }
  | { type: 'chip'; id: MomentId }
  | { type: 'door' }
  | { type: 'win' }

export interface WinResult {
  hits: number
  stars: number
  /** seconds from the start of the run */
  secs: number
}

/** What the sim needs from the world around it. The game wires these to sound, toasts and the win card. */
export interface Host {
  emit(e: SoundEvent): void
  toast(msg: string, ms?: number): void
  holdToast(on: boolean): void
  win(r: WinResult): void
}
