/**
 * The zoom intro of Into the atom as plain numbers: Tardi sits in a moss water drop, and the player zooms (a pinch, a
 * scroll or a held button) through three stops, each with a card showing the real size:
 *
 *   0  a water drop            about 1 mm
 *   1  a water molecule, H₂O   about 0.3 nm
 *   2  a hydrogen atom         about 0.1 nm (106 pm across)
 *
 * From the last stop Tardi lands in the electron cloud and drifts down (the fall); then play starts. The shrink is the
 * one fictional step; the sizes are real. Nothing here knows about three.js or React: the scene reads `pv` and `u`.
 */

export type IntroMode = 'full' | 'short' | 'none'
export type IntroPhase = 'zoom' | 'fall' | 'done'

export interface IntroStop {
  id: 'drop' | 'h2o' | 'h'
  name: string
  /** what the card says: the real size */
  size: string
  /** how big the thing is, in metres */
  meters: number
  /** how much of the world the screen shows at this stop (its short side), in metres */
  view: number
  /** one line under the size */
  note: string
}

export const STOPS: readonly IntroStop[] = [
  { id: 'drop', name: 'A drop of water', size: 'about 1 mm', meters: 1e-3, view: 2.07e-3, note: "Tardi's home: a drop on a moss strand. Tardi is shrinking for this trip." },
  { id: 'h2o', name: 'A water molecule (H₂O)', size: 'about 0.3 nm', meters: 3e-10, view: 7.3e-10, note: 'One oxygen atom and two hydrogen atoms, a million times smaller than the drop.' },
  { id: 'h', name: 'A hydrogen atom', size: 'about 0.1 nm', meters: 1.06e-10, view: 1.62e-10, note: '106 pm across: one proton and one electron. Next stop: inside the cloud.' },
]

/** how many metres one world unit of the atom is: the hydrogen atom's 1s sphere is 5.4 units across and 106 pm */
export const M_PER_UNIT = 106e-12 / 5.4

/** the seconds a held button takes to cross each segment of the zoom, and the fall at the end */
export const SEGMENT_S = [3.4, 2.4] as const
export const FALL_S = 9
/** the short version: the whole intro in 3 s */
export const SHORT = { zoomS: 1.5, fallS: 1.5 }
/** a card stays at least this long before the zoom lets go of its stop */
export const MIN_DWELL = 0.9
/** the pause between two scroll events that makes the next one a new gesture */
const IDLE_GESTURE = 0.15

/**
 * Which intro plays. The first run is full; once it has been seen, a 3 s version (a tap skips it). Restart skips it
 * entirely. Reduced motion always gets the short one.
 */
export function introMode({ seen, restart = false, reduced = false }: { seen: boolean; restart?: boolean; reduced?: boolean }): IntroMode {
  if (restart) return 'none'
  return seen || reduced ? 'short' : 'full'
}

/** the same smooth easing the scene uses inside a segment */
export const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

/** The metres the screen's short side shows at zoom position `p` (0 to 2): log-linear between the stops. */
export function viewMetersAt(p: number): number {
  const q = Math.min(STOPS.length - 1, Math.max(0, p))
  const i = Math.min(STOPS.length - 2, Math.floor(q)), t = ease(q - i)
  const a = Math.log10(STOPS[i].view), b = Math.log10(STOPS[i + 1].view)
  return Math.pow(10, a + (b - a) * t)
}

/**
 * The state of the intro. `p` is where the zoom is going (0 at the drop, 1 at the molecule, 2 at the atom) and `pv`
 * follows it smoothly, which is what the scene draws. At a stop the zoom holds and the card shows; to go on the player
 * zooms again with a new gesture (a button pressed again, or a scroll after a pause), after a short dwell.
 */
export class Intro {
  readonly mode: IntroMode
  phase: IntroPhase
  /** where the zoom is going, and the smoothed value the scene draws */
  p = 0
  pv = 0
  /** the stop the zoom is holding at, or null while it moves */
  stop: number | null = 0
  /** the fall, 0 to 1 */
  u = 0
  /** how long the zoom has held at this stop, seconds */
  dwell = 0
  /** set when the intro ended by a skip rather than by running out */
  skipped = false
  /** the metres across the screen's short side during the fall; the scene sets it from the camera */
  fallView = STOPS[2].view
  /** real seconds since the intro began */
  t = 0
  /** every stop the zoom reached, in order, for scripted checks */
  readonly reached: number[] = [0]

  private pressing = false
  private nudged = 0
  private idle = 0
  private armed = false
  private readonly fallS: number

  constructor(mode: IntroMode) {
    this.mode = mode
    this.fallS = mode === 'short' ? SHORT.fallS : FALL_S
    this.phase = mode === 'none' ? 'done' : 'zoom'
    if (mode === 'short') this.stop = null
    if (mode === 'none') this.stop = null
  }

  get done() {
    return this.phase === 'done'
  }

  /** the stop whose card is on screen: the zoom is holding there and has arrived (the smoothed value has caught up) */
  get cardStop(): number | null {
    return this.mode === 'full' && this.phase === 'zoom' && this.stop !== null && Math.abs(this.pv - this.stop) < 0.04 ? this.stop : null
  }

  /** the metres across the screen's short side right now */
  get viewMeters() {
    return this.phase === 'zoom' ? viewMetersAt(this.pv) : this.fallView
  }

  /** a held button or key */
  press(on: boolean) {
    this.pressing = on
  }

  /** a scroll or a pinch: `amount` is a fraction of one segment, always forward (the zoom never goes back) */
  nudge(amount: number) {
    if (this.mode !== 'full' || this.phase !== 'zoom') return
    this.nudged += Math.min(0.15, Math.abs(amount))
    this.idle = 0
  }

  /** a tap in the short version, or the skip button: straight to play */
  skip() {
    if (this.phase === 'done') return
    this.skipped = true
    this.phase = 'done'
    this.stop = null
  }

  update(rdt: number) {
    if (this.phase === 'done') return
    this.t += rdt
    if (this.phase === 'zoom') this.zoom(rdt)
    else this.fall(rdt)
  }

  private zoom(dt: number) {
    if (this.mode === 'short') {
      this.p += (dt * (STOPS.length - 1)) / SHORT.zoomS
      this.pv = this.p
      if (this.p >= STOPS.length - 1) {
        this.p = this.pv = STOPS.length - 1
        this.phase = 'fall'
      }
      return
    }
    const active = this.pressing || this.nudged > 0
    if (this.stop !== null) {
      this.dwell += dt
      if (!active) {
        this.idle += dt
        if (this.idle >= IDLE_GESTURE) this.armed = true
      } else if (!this.armed || this.dwell < MIN_DWELL) {
        // the gesture that brought the zoom here, or one too soon, does not carry it on
        this.idle = 0
        this.nudged = 0
      } else {
        this.stop = null
      }
    }
    if (this.stop === null) {
      // the stop just behind: the zoom is between it and the next one
      const seg = this.reached[this.reached.length - 1]
      if (seg >= STOPS.length - 1) {
        // left the last stop: Tardi lands
        this.phase = 'fall'
        this.pv = this.p
        return
      }
      let step = this.nudged
      if (this.pressing) step += dt / SEGMENT_S[seg]
      this.nudged = 0
      const next = this.p + step
      // it never runs past a stop in one go
      if (next >= seg + 1) {
        this.p = seg + 1
        this.stop = seg + 1
        this.dwell = 0
        this.armed = false
        this.idle = 0
        this.reached.push(seg + 1)
      } else this.p = next
    }
    // the drawn value eases toward the target; it never runs backwards
    this.pv = Math.min(this.p, this.pv + (this.p - this.pv) * Math.min(1, dt * 9))
  }

  private fall(dt: number) {
    this.u = Math.min(1, this.u + dt / this.fallS)
    if (this.u >= 1) {
      this.phase = 'done'
      this.stop = null
    }
  }
}
