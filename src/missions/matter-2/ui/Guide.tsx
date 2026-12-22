import { useEffect, useRef } from 'react'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'
import { edgePointer } from '../sim/edge'

type Props = { game: Matter2Game }

/** The one goal line at the top: what to do next, from the state of the atom and of what Tardi carries. */
export function GoalLine({ game }: Props) {
  const g = useStore(game.goal)
  return (
    <div className={'goal' + (g.text ? ' on' : '')} role="status" aria-live="polite">
      {g.text}
    </div>
  )
}

/** The first run's hints, one at a time, each when the player reaches its step. A closed or finished hint never comes back. */
export function HintCard({ game }: Props) {
  const h = useStore(game.hintView)
  if (!h) return null
  return (
    <div className="hint" role="status" key={h.id}>
      <div className="hk">Hint {h.step} of 4</div>
      <p>{h.text}</p>
      <button onClick={() => game.hints.dismiss()}>Got it</button>
    </div>
  )
}

/**
 * The soft pointer: a ring on the nearest particle the atom needs (or the nucleus, or the orbital to drop into) when it is in
 * sight, and at the edge of the screen an arrow toward it when it is not, with its name. Written straight to the DOM each frame.
 */
export function Pointer({ game }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLSpanElement>(null)
  const label = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let name = ''
    return game.onFrame(() => {
      const el = root.current, t = game.aimTarget
      if (!el || !arrow.current || !label.current) return
      if (!t) {
        el.style.display = 'none'
        return
      }
      const e = edgePointer(game.toCamera(t.pos), game.view)
      el.style.display = 'block'
      el.dataset.mode = e.onScreen ? 'ring' : 'arrow'
      el.style.transform = `translate(${e.x.toFixed(1)}px,${e.y.toFixed(1)}px)`
      if (t.label !== name) {
        name = t.label
        label.current.textContent = name
      }
      // the arrow turns toward the target; its name sits on the side nearer the middle of the screen, so it stays whole
      arrow.current.style.transform = `rotate(${e.angle.toFixed(3)}rad)`
      label.current.style.transform = e.onScreen ? 'translate(-50%, 26px)' : `translate(calc(-50% - ${(Math.cos(e.angle) * 34).toFixed(1)}px), calc(-50% - ${(Math.sin(e.angle) * 30).toFixed(1)}px))`
    })
  }, [game])
  return (
    <div className="pointer" ref={root} aria-hidden="true" data-mode="arrow">
      <span className="parrow" ref={arrow} />
      <span className="plabel" ref={label} />
    </div>
  )
}
