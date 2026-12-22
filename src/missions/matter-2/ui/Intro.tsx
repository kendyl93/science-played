import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'
import { STOPS } from '../sim/intro'
import { counterText, DECADES, rulerAt, scaleBar } from '../sim/scalebar'
import { INTRO_TEXT } from '../texts'

/**
 * The overlay of the dive: the counter of the view's width (it spins down through the powers of ten) with its ruler, the size
 * cards that slide in over the moving dive, a scale bar with the real size, and Skip on the first run. The 3D scene does the drawing.
 * Nothing here takes the player's input but the skip: the dive runs by itself.
 */
export function IntroOverlay({ game }: { game: Matter2Game }) {
  const v = useStore(game.introView)
  const navigate = useNavigate()
  const bar = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLElement>(null)
  const label = useRef<HTMLElement>(null)
  const counter = useRef<HTMLDivElement>(null)
  const num = useRef<HTMLElement>(null)
  const unit = useRef<HTMLElement>(null)
  const dot = useRef<HTMLElement>(null)
  const fill = useRef<HTMLElement>(null)
  const ticks = useRef<(HTMLElement | null)[]>([])
  const card = useRef<HTMLDivElement>(null)

  // the counter, the scale bar and the sliding card follow the dive every frame, written straight to the DOM
  useEffect(
    () =>
      game.onFrame(() => {
        const i = game.drive.intro
        if (i.done) return
        const m = i.viewMeters
        if (bar.current && line.current && label.current) {
          const b = scaleBar(m, Math.min(innerWidth, innerHeight))
          line.current.style.width = b.px.toFixed(1) + 'px'
          label.current.textContent = b.label
        }
        if (counter.current && num.current && unit.current && dot.current && fill.current) {
          const c = counterText(m), at = rulerAt(m)
          num.current.textContent = c.num
          unit.current.textContent = c.unit
          dot.current.style.left = (at * 100).toFixed(2) + '%'
          fill.current.style.width = (at * 100).toFixed(2) + '%'
          DECADES.forEach((d, k) => ticks.current[k]?.classList.toggle('lit', rulerAt(Math.pow(10, d.log)) <= at + 1e-6))
          // the counter makes way once the dive bursts into the cloud
          counter.current.style.opacity = i.phase === 'zoom' ? '1' : String(Math.max(0, 1 - i.u * 9))
        }
        if (card.current) {
          // slides in from the right and out to the left, over the moving dive; nothing shows between cards
          const c = i.card, s = c ? c.slide : 0
          card.current.style.opacity = s.toFixed(3)
          card.current.style.transform = `translateX(${c ? ((1 - s) * (c.out ? -70 : 70)).toFixed(1) : 70}px)`
        }
      }),
    [game],
  )

  const stop = v.card === null ? null : STOPS[v.card]
  const full = v.mode === 'full'
  return (
    <div className="intro" data-phase={v.phase} data-mode={v.mode}>
      <div className="top">
        <div className="nav">
          <button className="alt" onClick={() => navigate('/matter')}>← Planet</button>
          {v.skippable && <button className="alt" onClick={() => game.skipIntro()}>Skip intro</button>}
        </div>
      </div>
      {full && (
        <div className="counter" ref={counter} aria-hidden="true">
          <div className="ck">Width of the view</div>
          <div className="cv">
            <b ref={num}>2.07</b>
            <em ref={unit}>mm</em>
          </div>
          <div className="ruler">
            <i className="rfill" ref={fill} />
            <i className="rdot" ref={dot} />
            {DECADES.map((d, k) => (
              <span key={d.label} className="tick" style={{ left: rulerAt(Math.pow(10, d.log)) * 100 + '%' }} ref={(e) => void (ticks.current[k] = e)}>
                <u />
                {d.label}
              </span>
            ))}
          </div>
        </div>
      )}
      <div className="istage">
        {full && v.phase !== 'done' && (
          <div className={'icard' + (stop ? ' on' : '')} ref={card} role="status" aria-live="polite">
            {stop && (
              <>
                <div className="ik">{v.card! + 1} of {STOPS.length}</div>
                <h2>{stop.name}</h2>
                <div className="isize"><b>{stop.size}</b> across</div>
                <p>{stop.note}</p>
              </>
            )}
          </div>
        )}
        {full && v.phase === 'fall' && stop === null && <div className="icap on" role="status">{INTRO_TEXT.fall}</div>}
        {v.mode === 'short' && <div className="icap on">{INTRO_TEXT.short}</div>}
      </div>
      <div className="sbar" aria-hidden="true" ref={bar}>
        <div className="sline"><i ref={line} /></div>
        <span ref={label} />
        <small>real size</small>
      </div>
    </div>
  )
}
