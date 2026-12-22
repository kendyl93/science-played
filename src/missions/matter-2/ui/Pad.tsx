import { useEffect, useRef } from 'react'
import type { Matter2Game } from '../game'
import { STICK_R } from '../game'

/**
 * The touch controls that are not the canvas's own: the joystick under the left thumb (the canvas reads the touch, this draws it:
 * a faint ring at rest, a ring and a knob where the thumb is) and the two buttons that take Tardi up and down.
 */
export function Pad({ game }: { game: Matter2Game }) {
  const rest = useRef<HTMLDivElement>(null)
  const live = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLElement>(null)
  useEffect(
    () =>
      game.onFrame(() => {
        const s = game.stick
        if (!rest.current || !live.current || !knob.current) return
        rest.current.style.opacity = s.active ? '0' : ''
        live.current.style.display = s.active ? '' : 'none'
        if (s.active) {
          live.current.style.transform = `translate(${s.ox.toFixed(1)}px,${s.oy.toFixed(1)}px)`
          knob.current.style.transform = `translate(${(s.kx - s.ox).toFixed(1)}px,${(s.ky - s.oy).toFixed(1)}px)`
        }
      }),
    [game],
  )
  const hold = (key: 'up' | 'down') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture?.(e.pointerId)
      game.pad[key] = true
    },
    onPointerUp: () => void (game.pad[key] = false),
    onPointerCancel: () => void (game.pad[key] = false),
    onLostPointerCapture: () => void (game.pad[key] = false),
  })
  return (
    <div className="pad" aria-hidden="true">
      <div className="stickrest" ref={rest}>
        <i />
        <span>fly</span>
      </div>
      <div className="stick" ref={live} style={{ display: 'none', width: STICK_R * 2, height: STICK_R * 2 }}>
        <b ref={knob} />
      </div>
      <div className="ud">
        <button className="alt" {...hold('up')} aria-label="Up">
          ▲
        </button>
        <button className="alt" {...hold('down')} aria-label="Down">
          ▼
        </button>
      </div>
    </div>
  )
}
