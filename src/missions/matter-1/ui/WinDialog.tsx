import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../../lib/store'
import { reward } from '../../../planet/reward'
import type { Matter1Game } from '../game'

/** The win card: stars by hits, time, and what to do for the third star. */
export function WinDialog({ game }: { game: Matter1Game }) {
  const r = useStore(game.result)
  const dlg = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (r && !d.open) d.showModal()
    else if (!r && d.open) d.close()
  }, [r])
  return (
    <dialog ref={dlg}>
      <h2>Tardi made it!</h2>
      <div className="bigstars">{r ? '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : '★★★'}</div>
      <p>
        {r &&
          `${r.hits} hit${r.hits === 1 ? '' : 's'} in ${Math.floor(r.secs / 60)} min ${r.secs % 60} s. ${
            r.stars < 3 ? 'Three stars needs 2 hits or fewer: curl up when hot atoms fly, or cool the plasma before you walk through.' : 'A perfect crossing.'
          }`}
      </p>
      <div className="row">
        <button onClick={() => game.reset()}>Play again</button>
        <button
          onClick={() => {
            // to the planet view, not the universe; a new best is handed over once so the stars can land there
            reward.queue(game.reward)
            navigate('/matter')
          }}
        >
          Back to map
        </button>
      </div>
    </dialog>
  )
}
