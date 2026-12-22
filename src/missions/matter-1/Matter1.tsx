import { useEffect, useRef, useState } from 'react'
import './matter1.css'
import { Matter1Game, keyFor } from './game'
import { Stage } from './Stage'
import { Hud } from './ui/Hud'
import { Labels } from './ui/Labels'
import { MomentCard } from './ui/MomentCard'
import { WinDialog } from './ui/WinDialog'

/**
 * Matter, mission 1: Into the states of matter. The simulation is plain TypeScript (`sim/`, `game.ts`) driven from the
 * render loop; this component wires the 3D stage and the React overlays to it.
 */
export function Matter1() {
  const [game] = useState(() => new Matter1Game())
  // decided once, like the reference: phones get a lighter scene
  const [{ small, reduced }] = useState(() => ({
    small: Math.min(innerWidth, innerHeight) < 600,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
  const root = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const title = document.title
    document.title = 'Into the states of matter'
    return () => void (document.title = title)
  }, [])

  // keyboard (the first tap or key starts the audio: see App.tsx)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.repeat) game.moments.dismiss()
      const t = e.target as Element | null
      if (t?.closest?.('dialog')) return
      if (t?.tagName === 'BUTTON' && (e.key === ' ' || e.key === 'Enter')) return
      const k = keyFor(e.key)
      if (!k) return
      e.preventDefault()
      if (!e.repeat) game.press(k, true)
    }
    const onKeyUp = (e: KeyboardEvent) => {
      const k = keyFor(e.key)
      if (k && k !== 'use') game.press(k, false)
    }
    const onBlur = () => game.releaseAll()
    const dismiss = () => game.moments.dismiss()
    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    addEventListener('blur', onBlur)
    addEventListener('pointerdown', dismiss, true)
    return () => {
      removeEventListener('keydown', onKeyDown)
      removeEventListener('keyup', onKeyUp)
      removeEventListener('blur', onBlur)
      removeEventListener('pointerdown', dismiss, true)
      game.releaseAll()
    }
  }, [game])

  useEffect(() => () => game.dispose(), [game])

  // the mission's sound: its files, the music (at the first tap, if there has not been one) and the steady loops
  useEffect(() => {
    game.audio.start()
    return () => game.audio.stop()
  }, [game])

  // ?debug on the address exposes the game for scripted checks
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __m1?: Matter1Game }).__m1 = game
    return () => void delete (window as unknown as { __m1?: Matter1Game }).__m1
  }, [game])

  return (
    <div className="m1" ref={root}>
      <Stage game={game} small={small} reduced={reduced} onReady={() => setReady(true)} />
      {!ready && <div className="loading">Loading Tardi's lab…</div>}
      <Labels game={game} root={root} />
      <Hud game={game} />
      <MomentCard game={game} />
      <WinDialog game={game} />
    </div>
  )
}
