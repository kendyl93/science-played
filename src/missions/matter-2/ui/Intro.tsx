import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'
import { STOPS } from '../sim/intro'
import { scaleBar } from '../sim/scalebar'
import { INTRO_TEXT } from '../texts'

/**
 * The zoom intro's overlay: the card for the stop the zoom is holding at, the button that zooms while held (scroll and
 * pinch work too), a scale bar with the real size throughout, and Skip on the first run. The 3D scene does the drawing.
 */
export function IntroOverlay({ game }: { game: Matter2Game }) {
  const v = useStore(game.introView)
  const navigate = useNavigate()
  const bar = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLElement>(null)
  const label = useRef<HTMLElement>(null)

  // the scale bar follows the zoom every frame, written straight to the DOM
  useEffect(
    () =>
      game.onFrame(() => {
        const i = game.drive.intro
        if (i.done || !bar.current || !line.current || !label.current) return
        const short = Math.min(innerWidth, innerHeight)
        const b = scaleBar(i.viewMeters, short)
        line.current.style.width = b.px.toFixed(1) + 'px'
        label.current.textContent = b.label
      }),
    [game],
  )

  const intro = game.drive.intro
  const stop = v.stop === null ? null : STOPS[v.stop]
  const falling = v.phase === 'fall'
  const hold = (on: boolean) => () => intro.press(on)
  return (
    <div className="intro" data-phase={v.phase} data-mode={v.mode}>
      <div className="top">
        <div className="nav">
          <button className="alt" onClick={() => navigate('/matter')}>← Planet</button>
          {v.skippable && <button className="alt" onClick={() => game.skipIntro()}>Skip intro</button>}
        </div>
      </div>
      <div className="istage">
        {v.mode === 'full' && v.phase === 'zoom' && (
          <>
            <div className={'icard' + (stop ? ' on' : '')} role="status" aria-live="polite">
              {stop && (
                <>
                  <div className="ik">Stop {v.stop! + 1} of {STOPS.length}</div>
                  <h2>{stop.name}</h2>
                  <div className="isize"><b>{stop.size}</b> across</div>
                  <p>{stop.note}</p>
                </>
              )}
            </div>
            <button
              className="zoom"
              onPointerDown={hold(true)}
              onPointerUp={hold(false)}
              onPointerLeave={hold(false)}
              onPointerCancel={hold(false)}
              onClick={(e) => {
                // a key press on the button (no pointer): zoom for a moment
                if (e.detail === 0) {
                  intro.press(true)
                  setTimeout(() => intro.press(false), 700)
                }
              }}
            >
              <b>{v.stop === null ? 'Zooming…' : v.stop === STOPS.length - 1 ? 'Hold to dive in' : 'Hold to zoom in'}</b>
              <small>{game.touch ? 'or pinch' : 'or scroll · or hold Space'}</small>
            </button>
          </>
        )}
        {v.mode === 'full' && falling && <div className="icap on" role="status">{INTRO_TEXT.fall}</div>}
        {v.mode === 'short' && <div className="icap on">{INTRO_TEXT.short}</div>}
      </div>
      <div className="sbar" aria-hidden="true">
        <div className="sline" ref={bar}><i ref={line} /></div>
        <span ref={label} />
        <small>real size</small>
      </div>
    </div>
  )
}
