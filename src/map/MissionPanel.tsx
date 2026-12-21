import { useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { missionPath, type ChapterInfo } from '../data/chapters'
import { useSave } from '../lib/save'

const starsText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

/**
 * A stand-in for the planet view: tapping a lit planet lists its missions in a card.
 *
 * Build step 5 replaces this with flying down to the planet and the mission path. To remove it: delete this file,
 * its styles (`.mpanel` in map.css) and the two lines in MapScreen that mention `MissionPanel`; nothing else knows it.
 */
export function MissionPanel({ chapter, onClose }: { chapter: ChapterInfo; onClose(): void }) {
  const save = useSave()
  const dlg = useRef<HTMLDialogElement>(null)
  // a native modal dialog: focus stays inside it, Escape closes it, the rest of the page goes inert
  useEffect(() => {
    const d = dlg.current
    if (d && !d.open) d.showModal()
  }, [])
  return (
    <dialog
      ref={dlg}
      className="mpanel"
      style={{ '--accent': chapter.color } as React.CSSProperties}
      aria-labelledby="mpanel-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dlg.current?.close()}
    >
      <div className="mpanel-body">
        <div className="mpanel-head">
          <h2 id="mpanel-title">{chapter.title}</h2>
          <button className="mpanel-x" aria-label="Close" onClick={() => dlg.current?.close()}>×</button>
        </div>
        <ul className="missions">
          {chapter.missions.map((m) => {
            const best = save.bestStars(m.id)
            const open = save.isUnlocked(m.id)
            return (
              <li key={m.id}>
                <span className="mname">{`${m.number} · ${m.title}`}</span>
                {!open ? (
                  <span className="mstate" aria-label="locked">🔒 locked</span>
                ) : (
                  <>
                    {best > 0 && <span className="mstars" aria-label={`${best} of 3 stars`}>{starsText(best)}</span>}
                    {m.built ? <Link to={missionPath(chapter, m)}>{best > 0 ? 'play again' : 'play'}</Link> : <span className="mstate">unlocked · coming soon</span>}
                  </>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </dialog>
  )
}
