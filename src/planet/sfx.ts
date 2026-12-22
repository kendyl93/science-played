import { sound as shared, type SoundKit } from '../lib/audio'
import type { Sfx } from './controller'

/** the planet view's sounds on the shared kit: the hero's steps, a tap on a stop, the star reward landing and the lock breaking */
export interface PlanetSfx extends Sfx {
  /** the Play button */
  play(): void
  /** the flight back to the map */
  back(): void
}

const STAR_RATE = [1, 1.26, 1.5]

export function createPlanetSfx(kit: SoundKit = shared): PlanetSfx {
  let foot = 0
  return {
    star: (n) => kit.play('star', { rate: STAR_RATE[Math.max(1, Math.min(3, n)) - 1] }),
    unlock() {
      kit.play('unlock')
      kit.play('unlockHarp', { delay: 0.15 })
    },
    // two footfalls in turn, each a touch different in pitch so a walk does not machine-gun one sample
    step() {
      foot++
      kit.play(foot % 2 ? 'step1' : 'step2', { rate: 0.94 + ((foot * 7) % 5) * 0.03 })
    },
    tap: () => kit.play('planetTap'),
    locked: () => kit.play('locked'),
    play: () => kit.play('play'),
    back: () => kit.play('mapBack'),
  }
}
