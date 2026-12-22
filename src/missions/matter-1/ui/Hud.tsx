import { memo, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useStore } from '../../../lib/store'
import { drawModel, type ModelState } from '../bubble'
import { ST, tempK } from '../format'
import type { Matter1Game } from '../game'
import { pT, T50, T_ION1, TB, TM } from '../sim/argon'
import type { ChipView } from '../sim/moments'

type Props = { game: Matter1Game }

// thermometer: log scale 20 K → 40,000 K, book state colours, threshold marks
const P = (t: number) => (pT(t) * 100).toFixed(2) + '%'
const TGRAD = `linear-gradient(90deg,var(--solid) 0 ${P(TM)},var(--liquid) ${P(TM)} ${P(TB)},var(--gas) ${P(TB)} ${P(T_ION1)},var(--plasma) ${P(T50)})`

const MissionCard = memo(function MissionCard({ game }: Props) {
  const [muted, setMuted] = useState(false)
  return (
    <section className="card mission">
      <p className="tag">Science, Played · Matter · Mission 1</p>
      <h1>Into the states of matter</h1>
      <p>Get Tardi the tardigrade to the exit door, top right. A crystal wall of frozen argon is in the way.</p>
      <div className="row">
        <button className="alt" onClick={() => game.hint()}>Hint</button>
        <button className="alt" onClick={() => game.reset()}>Restart</button>
        <button className="alt" onClick={() => setMuted(game.sound.toggleMute())}>{muted ? 'Sound off' : 'Sound on'}</button>
      </div>
    </section>
  )
})

function Chip({ view }: { view: ChipView | null }) {
  // keep the last chip's text while it fades out
  const [shown, setShown] = useState(view)
  if (view && view !== shown) setShown(view)
  return (
    <div
      className={'chip' + (view ? ' on' : '')}
      role="status"
      style={shown ? { background: `linear-gradient(90deg,${ST[shown.from][1]},${ST[shown.to][1]})` } : undefined}
    >
      {shown ? `${shown.title} · ${tempK(shown.T, shown.approx)}` : ''}
    </div>
  )
}

function Readout({ game }: Props) {
  const h = useStore(game.hud)
  const chip = useStore(game.moments.chip)
  return (
    <section className="card read">
      <div className="big">{h.tK}</div>
      <div className="sub">{h.tC}</div>
      <div className="pill" style={{ background: h.stateBg }}>{h.state}</div>
      <div className="therm" aria-hidden="true">
        <div className="tbar" style={{ '--tgrad': TGRAD } as CSSProperties}>
          <b className="tmark" style={{ left: h.mark.toFixed(2) + '%' }} />
          {[TM, TB, T50].map((t) => (
            <i key={t} className="tk" style={{ left: P(t) }} />
          ))}
        </div>
        <div className="tlab">
          <span style={{ left: P(TM), transform: 'translateX(-50%)' }}>83.8 · 87.3</span>
          <span style={{ right: 0 }}>~{Math.round(T50 / 1000)},000 K</span>
        </div>
      </div>
      <div className="ion">
        Ionized: <b>{h.ionPct}</b>
        <div><i style={{ width: h.ionW + '%' }} /></div>
      </div>
      <div className="hits">
        Hits: <b>{h.hits}</b> <span className="st">{h.stars}</span>
      </div>
      <Chip view={chip} />
    </section>
  )
}

function Toast({ game }: Props) {
  const t = useStore(game.toasts.view)
  return (
    <div className={'toast' + (t.on ? ' on' : '')} role="status">
      {t.text}
    </div>
  )
}

/** the zoom bubble: the particle model of whatever state the argon is in */
const ZoomBubble = memo(function ZoomBubble({ game }: Props) {
  const cv = useRef<HTMLCanvasElement>(null)
  const cap = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const g = cv.current!.getContext('2d')!
    return game.onFrame(() => {
      const s = game.sim
      const st: ModelState = s.melt === 0 ? 'solid' : s.melt < 1 ? 'melting' : s.boil === 0 ? 'liquid' : s.boil < 1 ? 'boiling' : game.x > 0.02 ? 'plasma' : 'gas'
      const text = drawModel(g, st, s.clock, s.T)
      if (cap.current && cap.current.textContent !== text) cap.current.textContent = text
    })
  }, [game])
  return (
    <div className="bubble">
      <canvas ref={cv} width={300} height={300} />
      <span ref={cap}>Up close: atoms locked by bonds</span>
    </div>
  )
})

function PadButton({ game, k, label, aria }: Props & { k: 'left' | 'right' | 'down' | 'use' | 'up'; label: string; aria?: string }) {
  return (
    <button
      aria-label={aria}
      onPointerDown={(e) => {
        e.preventDefault()
        game.sound.init()
        e.currentTarget.setPointerCapture(e.pointerId)
        game.press(k, true)
      }}
      onPointerUp={() => game.press(k, false)}
      onPointerCancel={() => game.press(k, false)}
      onLostPointerCapture={() => game.press(k, false)}
    >
      {label}
    </button>
  )
}

export function Hud({ game }: Props) {
  return (
    <div className="hud">
      <div className="top">
        <MissionCard game={game} />
        <Readout game={game} />
      </div>
      <Toast game={game} />
      <div className="bottom">
        <ZoomBubble game={game} />
        <div className="card keys">
          <b>← →</b> walk · <b>↑</b> jump / swim / climb · <b>↓</b> hold to curl into a tun · <b>E</b> pull lever
        </div>
        <div className="pads">
          <div className="pad">
            <PadButton game={game} k="left" label="◀" aria="Left" />
            <PadButton game={game} k="right" label="▶" aria="Right" />
          </div>
          <div className="pad">
            <PadButton game={game} k="down" label="Curl" />
            <PadButton game={game} k="use" label="Use" />
            <PadButton game={game} k="up" label="Jump" />
          </div>
        </div>
      </div>
    </div>
  )
}
