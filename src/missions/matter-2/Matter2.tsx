import { useEffect, useState } from 'react'
import './matter2.css'
import { Matter2Game } from './game'
import { Stage } from './Stage'
import { IntroCard } from './ui/IntroCard'

/**
 * Matter, mission 2: Into the atom. The atom's data and the orbiting camera are plain TypeScript (`sim/`, `orbit.ts`,
 * `game.ts`) driven from the render loop; this component wires the 3D stage and the React overlay to it.
 */
export function Matter2() {
  // decided once, like Matter 1: phones get a lighter scene
  const [env] = useState(() => ({
    small: Math.min(innerWidth, innerHeight) < 600,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
  const [game] = useState(() => new Matter2Game(env))
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const title = document.title
    document.title = 'Into the atom'
    return () => void (document.title = title)
  }, [])

  useEffect(() => () => game.dispose(), [game])

  // ?debug on the address exposes the game for scripted checks
  useEffect(() => {
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __m2?: Matter2Game }).__m2 = game
    return () => void delete (window as unknown as { __m2?: Matter2Game }).__m2
  }, [game])

  return (
    <div className="m2">
      <Stage game={game} small={env.small} reduced={env.reduced} onReady={() => setReady(true)} />
      {!ready && <div className="loading">Shrinking Tardi…</div>}
      <div className="hud">
        <IntroCard />
      </div>
    </div>
  )
}
