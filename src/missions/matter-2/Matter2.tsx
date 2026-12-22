import { useEffect, useState } from 'react'
import './matter2.css'
import { useStore } from '../../lib/store'
import { Matter2Game } from './game'
import { Stage } from './Stage'
import { Hud } from './ui/Hud'
import { IntroOverlay } from './ui/Intro'
import { Labels } from './ui/Labels'
import { WinDialog } from './ui/WinDialog'

/**
 * Matter, mission 2: Into the atom. The forge rules and the orbiting camera are plain TypeScript (`sim/`, `orbit.ts`,
 * `game.ts`) driven from the render loop; this component wires the 3D stage, the keys and the React overlays to it.
 */
export function Matter2() {
  // decided once, like Matter 1: phones get a lighter scene
  const [env] = useState(() => ({
    small: Math.min(innerWidth, innerHeight) < 600,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
  const [game] = useState(() => new Matter2Game(env))
  const [ready, setReady] = useState(false)
  const intro = useStore(game.introView)

  useEffect(() => {
    const title = document.title
    document.title = 'Into the atom'
    return () => void (document.title = title)
  }, [])

  // keyboard: WASD (or the arrows) fly relative to the camera, R and F rise and sink, Q and E flip the charge, T curls into a tun, Space lets go
  useEffect(() => {
    const down = new Set<string>()
    const sync = () => {
      const k = game.keys
      k.fwd = (down.has('w') || down.has('arrowup') ? 1 : 0) - (down.has('s') || down.has('arrowdown') ? 1 : 0)
      k.right = (down.has('d') || down.has('arrowright') ? 1 : 0) - (down.has('a') || down.has('arrowleft') ? 1 : 0)
      k.up = (down.has('r') ? 1 : 0) - (down.has('f') ? 1 : 0)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as Element | null
      if (t?.closest?.('dialog')) return
      const key = e.key.toLowerCase()
      game.sound.init()
      const zoom = game.drive.intro
      if (!zoom.done) {
        // the zoom intro: Space, Enter, W, the up arrow or + zoom in while held; any key skips the 3 s version
        if (t?.tagName === 'BUTTON' && (key === ' ' || key === 'enter')) return
        if (zoom.mode === 'short') game.skipIntro()
        else if (key === ' ' || key === 'enter' || key === 'w' || key === 'arrowup' || key === '+' || key === '=') zoom.press(true)
        else return
        e.preventDefault()
        return
      }
      if (t?.tagName === 'BUTTON' && (key === ' ' || key === 'enter')) return
      if ('wasdrf'.includes(key) && key.length === 1) down.add(key)
      else if (key.startsWith('arrow')) down.add(key)
      else if (key === 'q' || key === 'e' || key === 't' || key === ' ') {
        if (!e.repeat) {
          if (key === 'q') game.toggle('minus')
          else if (key === 'e') game.toggle('plus')
          else if (key === 't') game.toggle('tun')
          else game.release()
        }
      } else return
      e.preventDefault()
      sync()
    }
    const onKeyUp = (e: KeyboardEvent) => {
      game.drive.intro.press(false)
      down.delete(e.key.toLowerCase())
      sync()
    }
    const onPointerDown = () => game.sound.init()
    const onBlur = () => {
      game.drive.intro.press(false)
      down.clear()
      game.releaseKeys()
    }
    addEventListener('keydown', onKeyDown)
    addEventListener('keyup', onKeyUp)
    addEventListener('blur', onBlur)
    addEventListener('pointerdown', onPointerDown)
    return () => {
      removeEventListener('pointerdown', onPointerDown)
      removeEventListener('keydown', onKeyDown)
      removeEventListener('keyup', onKeyUp)
      removeEventListener('blur', onBlur)
      game.releaseKeys()
    }
  }, [game])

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
      {intro.phase === 'done' ? (
        <>
          <Labels game={game} />
          <Hud game={game} />
        </>
      ) : (
        <IntroOverlay game={game} />
      )}
      <WinDialog game={game} />
    </div>
  )
}
