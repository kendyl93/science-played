import { A, COLS, N } from './level'
import type { Sim } from './state'

/**
 * The per-frame easing the sim keeps for the drawing: frozen atoms glide into their cells, the door
 * lifts, the clock runs, and the lever blink and the shock flash count down. `dt` is game time, `rdt` real time.
 */
export function settle(s: Sim, dt: number, rdt: number) {
  s.clock += dt
  const f = Math.min(1, dt * 8)
  for (let i = 0; i < N; i++) {
    if (s.phase[i] !== 0) continue
    const c = s.cell[i] % COLS, r = (s.cell[i] / COLS) | 0
    s.pos[i * 2] += ((c + 0.5) * A - s.pos[i * 2]) * f
    s.pos[i * 2 + 1] += ((r + 0.5) * A - s.pos[i * 2 + 1]) * f
  }
  for (const l of s.levers) l.autoOff = Math.max(0, l.autoOff - rdt)
  s.doorLift += ((s.doorOpen ? 2.3 : 0) - s.doorLift) * Math.min(1, dt * 2)
  s.shockT = Math.max(0, s.shockT - dt)
}
