import { WinCard } from '../../../components/WinCard'
import { winCardSound } from '../../../components/winSound'
import { useStore } from '../../../lib/store'
import type { Matter1Game } from '../game'

/** Matter 1's win: stars by hits, time, and what to do for the third star, on the shared win card. */
export function WinDialog({ game }: { game: Matter1Game }) {
  const r = useStore(game.result)
  const message = r
    ? `${r.hits} hit${r.hits === 1 ? '' : 's'} in ${Math.floor(r.secs / 60)} min ${r.secs % 60} s. ${
        r.stars < 3 ? 'Three stars needs 2 hits or fewer: curl up when hot atoms fly, or cool the plasma before you walk through.' : 'A perfect crossing.'
      }`
    : ''
  return <WinCard hero="Tardi" chapter="matter" stars={r?.stars ?? null} message={message} reward={() => game.reward} onPlayAgain={() => game.reset()} sound={winCardSound} />
}
