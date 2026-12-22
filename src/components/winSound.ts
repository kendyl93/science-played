import { sound } from '../lib/audio'
import type { WinCardSound } from './WinCard'

/** The win card's sound, for every mission: a harp and a low chime as it opens, then a glockenspiel note for each star, climbing; the buttons click. */
export const winCardSound: WinCardSound = {
  open(stars) {
    sound.play('win')
    sound.play('winChime', { delay: 0.1 })
    for (let i = 0; i < stars; i++) sound.play('star', { rate: [1, 1.26, 1.5][i], delay: 0.7 + i * 0.35 })
  },
  button: () => sound.play('button'),
}
