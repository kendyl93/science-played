import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import type { ChapterId } from '../data/chapters'
import { reward, type Reward } from '../planet/reward'
import './wincard.css'

/** the sounds a mission may give its win card; Matter 1 gives none and its card stays silent here */
export interface WinCardSound {
  /** the card opened with this many stars */
  open(stars: number): void
  /** a button of the card was pressed */
  button(): void
}

export interface WinCardProps {
  /** the chapter's hero: "Tardi made it!" */
  hero: string
  /** the chapter that holds the mission; "Back to map" goes to its planet view, `#/<chapter>` */
  chapter: ChapterId
  /** the stars just earned (1 to 3). `null` while the mission is still being played: the card is closed. */
  stars: number | null
  /** the line under the stars, written by the mission: its score, its time, what to do for a third star */
  message: string
  /** what this run added to the best, read when "Back to map" is pressed; the planet view replays it once */
  reward(): Reward | null
  onPlayAgain(): void
  sound?: WinCardSound
}

/**
 * The win card every mission shows: the hero's name, the stars, a line from the mission, "Play again" and
 * "Back to map". It is a modal dialog, so it opens and closes with `stars`. A mission may retheme it by setting
 * the `--wc-*` custom properties (see wincard.css) on an ancestor.
 */
export function WinCard({ hero, chapter, stars, message, reward: getReward, onPlayAgain, sound }: WinCardProps) {
  const dlg = useRef<HTMLDialogElement>(null)
  const navigate = useNavigate()
  useEffect(() => {
    const d = dlg.current
    if (!d) return
    if (stars !== null && !d.open) {
      d.showModal()
      sound?.open(stars)
    } else if (stars === null && d.open) d.close()
  }, [stars])
  const n = stars ?? 3
  return (
    <dialog className="wincard" ref={dlg}>
      <h2>{hero} made it!</h2>
      <div className="bigstars">{'★'.repeat(n) + '☆'.repeat(3 - n)}</div>
      <p>{message}</p>
      <div className="row">
        <button
          onClick={() => {
            sound?.button()
            onPlayAgain()
          }}
        >
          Play again
        </button>
        <button
          onClick={() => {
            // to the planet view, not the universe; a new best is handed over once so the stars can land there
            sound?.button()
            reward.queue(getReward())
            navigate(`/${chapter}`)
          }}
        >
          Back to map
        </button>
      </div>
    </dialog>
  )
}
