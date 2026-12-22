import { WinCard, type WinCardSound } from '../../../components/WinCard'
import { sound } from '../../../lib/audio'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'

/** the win card's sound: a harp and a low chime as it opens, then a glockenspiel note for each star, climbing; the buttons click */
const WIN_SOUND: WinCardSound = {
  open(stars) {
    sound.play('win')
    sound.play('winChime', { delay: 0.1 })
    for (let i = 0; i < stars; i++) sound.play('star', { rate: [1, 1.26, 1.5][i], delay: 0.7 + i * 0.35 })
  },
  button: () => sound.play('button'),
}

/** Matter 2's win on the shared win card: stars by slips, the time, and what the third star needs. */
export function WinDialog({ game }: { game: Matter2Game }) {
  const r = useStore(game.result)
  const message = r
    ? `Neon: 10 protons, 10 neutrons, 10 electrons. ${r.slips} slip${r.slips === 1 ? '' : 's'} in ${Math.floor(r.secs / 60)} min ${r.secs % 60} s. ${
        r.stars < 3 ? 'Three stars needs 2 slips or fewer: add a neutron before a proton, put each electron in the lowest orbital with room, and curl up when an alpha crosses.' : 'A clean forge.'
      }`
    : ''
  return <WinCard hero="Tardi" chapter="matter" stars={r?.stars ?? null} message={message} reward={() => game.reward} onPlayAgain={() => game.reset()} sound={WIN_SOUND} />
}
