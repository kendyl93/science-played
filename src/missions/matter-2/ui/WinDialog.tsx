import { WinCard } from '../../../components/WinCard'
import { winCardSound } from '../../../components/winSound'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'

/** Matter 2's win on the shared win card: stars by slips, the time, and what the third star needs. */
export function WinDialog({ game }: { game: Matter2Game }) {
  const r = useStore(game.result)
  const message = r
    ? `Neon: 10 protons, 10 neutrons, 10 electrons. ${r.slips} slip${r.slips === 1 ? '' : 's'} in ${Math.floor(r.secs / 60)} min ${r.secs % 60} s. ${
        r.stars < 3 ? 'Three stars needs 2 slips or fewer: add a neutron before a proton, put each electron in the lowest orbital with room, and curl up when an alpha crosses.' : 'A clean forge.'
      }`
    : ''
  return <WinCard hero="Tardi" chapter="matter" stars={r?.stars ?? null} message={message} reward={() => game.reward} onPlayAgain={() => game.reset()} sound={winCardSound} />
}
