import type { Vec3 } from './atom'

/** seconds from the neon win to the glow at full, to the card, to the exit starting to open, and how long it takes to open */
export const FINALE = { GLOW_S: 2.8, CARD_AT: 0.9, EXIT_AT: 3.2, OPEN_S: 1.3, THROUGH_S: 1.5, REACH: 1.7, RADIUS: 8.2 }

export type FinaleState = 'idle' | 'glow' | 'open' | 'through' | 'done'

/** the eight diagonal directions: the gaps between the three 2p lobes, where nothing else is drawn */
const DIAGONALS: Vec3[] = []
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) DIAGONALS.push([x, y, z].map((v) => (v / Math.sqrt(3)) * FINALE.RADIUS) as Vec3)

/**
 * Where the exit opens: one of the diagonal gaps, the one farthest from Tardi. `apart` (0 to 1) says how clearly a gap
 * stands out on screen, away from the glowing nucleus (a gap seen straight through the nucleus is hard to find), and
 * counts for up to one and a half times the flight's length.
 */
export function chooseExit(tardi: Vec3, apart?: (gap: Vec3) => number): Vec3 {
  let best = DIAGONALS[0], bs = -1
  for (const d of DIAGONALS) {
    const far = Math.hypot(d[0] - tardi[0], d[1] - tardi[1], d[2] - tardi[2]) / (2 * FINALE.RADIUS)
    const v = far + (apart ? 1.5 * apart(d) : 0)
    if (v > bs) {
      bs = v
      best = d
    }
  }
  return [...best]
}

/**
 * Neon is made: every orbital is full, so the atom is stable. The atom glows its real red-orange (`glow`, 0 to 1), the
 * neon card shows, and the glow opens an exit (`open`, 0 to 1). When Tardi reaches the open exit the mission ends:
 * `through` runs for a moment (Tardi goes in), then the state is `done`. Plain numbers; the scene draws them.
 */
export class Finale {
  state: FinaleState = 'idle'
  /** seconds since the win */
  t = 0
  glow = 0
  open = 0
  /** 0 to 1 while Tardi goes through the exit */
  through = 0
  exit: Vec3 | null = null
  /** whether the neon card was asked for (once) */
  cardShown = false

  /** the neon win: the glow begins, and the exit's place is fixed now */
  start(tardi: Vec3, apart?: (gap: Vec3) => number) {
    if (this.state !== 'idle') return
    this.state = 'glow'
    this.t = 0
    this.exit = chooseExit(tardi, apart)
  }

  reset() {
    this.state = 'idle'
    this.t = this.glow = this.open = this.through = 0
    this.exit = null
    this.cardShown = false
  }

  /** a frame. Returns what just began: 'card' when the neon card is due, 'open' when the exit starts to open, 'done' when the mission ends. */
  update(dt: number, tardi: Vec3): 'card' | 'open' | 'done' | null {
    if (this.state === 'idle' || this.state === 'done') return null
    this.t += dt
    this.glow = smooth(this.t / FINALE.GLOW_S)
    let event: 'card' | 'open' | 'done' | null = null
    if (!this.cardShown && this.t >= FINALE.CARD_AT) {
      this.cardShown = true
      event = 'card'
    }
    if (this.state === 'glow' && this.t >= FINALE.EXIT_AT) {
      this.state = 'open'
      event = event ?? 'open'
    }
    if (this.state !== 'glow') this.open = smooth((this.t - FINALE.EXIT_AT) / FINALE.OPEN_S)
    if (this.state === 'open' && this.exit && this.open > 0.55 && dist(tardi, this.exit) <= FINALE.REACH) {
      this.state = 'through'
      this.through = 0
    } else if (this.state === 'through') {
      this.through = Math.min(1, this.through + dt / FINALE.THROUGH_S)
      if (this.through >= 1) {
        this.state = 'done'
        event = 'done'
      }
    }
    return event
  }
}

const smooth = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
const dist = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])
