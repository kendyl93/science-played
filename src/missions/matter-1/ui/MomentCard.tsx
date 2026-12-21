import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useStore } from '../../../lib/store'
import { drawModel } from '../bubble'
import { ST, tempC, tempK } from '../format'
import type { Matter1Game } from '../game'
import { CARD_S, type MomentView, type StateKey } from '../sim/moments'

const Pill = ({ k }: { k: StateKey }) => <i style={{ background: ST[k][1] }}>{ST[k][0]}</i>

/**
 * The state-change card: real temperature, a before → after model, one sentence on why. It sits near
 * the top centre, under the HUD cards if they are in the way, and drops low if it would cover Tardi.
 */
export function MomentCard({ game }: { game: Matter1Game }) {
  const view = useStore(game.moments.current)
  // keep the last card's content while it fades out
  const [shown, setShown] = useState<MomentView | null>(view)
  if (view && view !== shown) setShown(view)

  const el = useRef<HTMLDivElement>(null)
  const a = useRef<HTMLCanvasElement>(null)
  const b = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLElement>(null)
  const placeT = useRef(0)

  function place() {
    const card = el.current
    const root = card?.closest('.m1')
    if (!card || !root) return
    placeT.current = 0.3
    const w = card.offsetWidth, h = card.offsetHeight, l = (innerWidth - w) / 2, r = l + w
    const over = (bb: DOMRect) => bb.width && bb.right > l - 6 && bb.left < r + 6
    let top = 12
    for (const e of [root.querySelector('.mission'), root.querySelector('.read')]) {
      if (!e) continue
      const bb = e.getBoundingClientRect()
      if (over(bb)) top = Math.max(top, bb.bottom + 8)
    }
    let floor = innerHeight - 12
    for (const e of ['.keys', '.pads', '.bubble'].map((q) => root.querySelector(q))) {
      if (!e) continue
      const bb = e.getBoundingClientRect()
      if (over(bb) && getComputedStyle(e).display !== 'none') floor = Math.min(floor, bb.top - 8)
    }
    // how far the card would reach into a 40 px box around Tardi (0 = clear)
    const low = floor - h, [tx, ty] = game.project(game.sim.tardi.x, game.sim.tardi.y)
    const into = (y: number) => (tx > l - 40 && tx < r + 40 ? Math.max(0, Math.min(y + h, ty + 40) - Math.max(y, ty - 40)) : 0)
    const goLow = low > top && into(top) > 0 && into(low) < into(top)
    card.style.top = (goLow ? low : top) + 'px'
    game.toasts.hold(goLow)
  }

  // a new card: place it before it fades in
  useLayoutEffect(() => {
    if (view) place()
  }, [view])

  useEffect(() => {
    const ca = a.current!.getContext('2d')!, cb = b.current!.getContext('2d')!
    return game.onFrame((rdt) => {
      const m = game.moments.current.get()
      if (!m) return
      drawModel(ca, m.from, game.rclock, m.T)
      drawModel(cb, m.to, game.rclock, m.T)
      if (bar.current) bar.current.style.transform = `scaleX(${Math.max(0, 1 - game.moments.age / CARD_S).toFixed(3)})`
      if ((placeT.current -= rdt) <= 0) place()
    })
  }, [game])

  return (
    <div className={'mom' + (view ? ' on' : '')} ref={el} role="status" aria-live="polite">
      <div className="momHead">
        <h2>{shown?.title ?? 'Melting'}</h2>
        <div className="momT">
          <b>{shown ? tempK(shown.T, shown.approx) : '83.8 K'}</b>
          <span>{shown ? tempC(shown.T, shown.approx) : '−189.4 °C'}</span>
        </div>
      </div>
      <div className="momSt">
        {shown && (
          <>
            <Pill k={shown.from} />→<Pill k={shown.to} />
          </>
        )}
      </div>
      <div className="momBody">
        <div className="momPics">
          <canvas ref={a} width={152} height={152} />→<canvas ref={b} width={152} height={152} />
        </div>
        <p className="momWhy">{shown?.why}</p>
      </div>
      <div className="momFoot">
        <span>{game.touch ? 'Tap anywhere to close' : 'Any key or click closes this'}</span>
        <div><i ref={bar} /></div>
      </div>
    </div>
  )
}
