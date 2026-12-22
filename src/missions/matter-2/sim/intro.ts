/**
 * The intro of Into the atom as plain numbers: one continuous "powers of ten" dive, with no stops. Tardi sits in a moss
 * water drop; the camera pushes in through the drop's skin, past tumbling water molecules, into a hydrogen atom, bursts into
 * its electron cloud and drifts down toward the nucleus. Three size cards slide in over the dive as it passes:
 *
 *   0  a water drop            about 1 mm
 *   1  a water molecule, H₂O   about 0.3 nm
 *   2  a hydrogen atom         about 0.1 nm (106 pm across)
 *
 * The shrink is the one fictional step; the sizes are real. Nothing here knows about three.js or React: the scene reads
 * `pv` (how far the dive is, 0 to 2) and `u` (the fall, 0 to 1), the overlay reads the counter and the card.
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
  { id: 'h2o', name: 'A water molecule (H₂O)', size: 'about 0.3 nm', meters: 3e-10, view: 7.3e-10, note: 'One oxygen atom and two hydrogen atoms, a million times smaller than the drop. They never sit still: this is heat.' },
  { id: 'h', name: 'A hydrogen atom', size: 'about 0.1 nm', meters: 1.06e-10, view: 1.62e-10, note: '106 pm across: one proton and one electron. Next: inside the cloud.' },
]

/** how many metres one world unit of the atom is: the hydrogen atom's 1s sphere is 5.4 units across and 106 pm */
export const M_PER_UNIT = 106e-12 / 5.4

/** the dive in seconds (the full version), and the fall that follows it: a burst into the cloud, then a drift down */
export const DIVE_S = 13.6
export const FALL_S = 9.5
/** the short version: the whole dive in 1.5 s and the fall in 1.5 s, 3 s in all */
export const SHORT = { zoomS: 1.5, fallS: 1.5 }

/**
 * The keyframes of the dive, in seconds of the full version: how far the dive is (`pv`: 0 the drop, 0.437 the drop's skin, 1 a water
 * molecule at its full size, 2 the hydrogen atom) and the width of the view in metres (as a power of ten). Both pass through
 * every keyframe without slowing to a stop, so the dive and the counter never hold.
 */
export const KEYS = {
  t: [0, 2.4, 4.6, 7.6, 10.8, 13.6],
  pv: [0, 0.1, 0.437, 0.8, 1, 2],
  /** log10 of the metres across the screen's short side: the drop's 2 mm, through the skin, a fast spin through the water, then slower to the atom's 162 pm */
  logView: [Math.log10(2.07e-3), -2.85, -3.5, -8.0, -9.14, Math.log10(1.62e-10)],
}

/** when each card is on screen (seconds of the full dive: it slides in, stays, slides out) */
export const CARD_WINDOWS: readonly [number, number][] = [
  [0.7, 4.3],
  [8.0, 11.6],
  [11.9, 16.2],
]

/**
 * Which intro plays. The first run is full; once it has been seen, a 3 s version (a tap skips it). Restart skips it
 * entirely. Reduced motion always gets the short one.
 */
export function introMode({ seen, restart = false, reduced = false }: { seen: boolean; restart?: boolean; reduced?: boolean }): IntroMode {
  if (restart) return 'none'
  return seen || reduced ? 'short' : 'full'
}

/** smoothstep, for the scene and the finale */
export const ease = (t: number) => {
  const k = Math.min(1, Math.max(0, t))
  return k * k * (3 - 2 * k)
}

/**
 * A monotone cubic through the points (Fritsch and Carlson): it never overshoots, and its slope is continuous, so a curve through
 * keyframes that only go one way never stops or doubles back.
 */
export function monotone(xs: readonly number[], ys: readonly number[]): (x: number) => number {
  const n = xs.length
  const h: number[] = [], d: number[] = [], m: number[] = new Array(n).fill(0)
  for (let i = 0; i < n - 1; i++) {
    h.push(xs[i + 1] - xs[i])
    d.push((ys[i + 1] - ys[i]) / h[i])
  }
  m[0] = d[0]
  m[n - 1] = d[n - 2]
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0
    else {
      const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1]
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])
    }
  }
  return (x) => {
    const q = Math.min(xs[n - 1], Math.max(xs[0], x))
    let i = 0
    while (i < n - 2 && q > xs[i + 1]) i++
    const t = (q - xs[i]) / h[i], t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]
  }
}

const pvCurve = monotone(KEYS.t, KEYS.pv)
const logViewCurve = monotone(KEYS.t, KEYS.logView)

/** how far the dive is at second `t` of the full version: 0 the drop, 1 a water molecule, 2 the hydrogen atom */
export const pvAt = (t: number) => pvCurve(t)
/** the metres across the screen's short side at second `t` of the dive: this is what the counter shows */
export const viewMetersAt = (t: number) => Math.pow(10, logViewCurve(t))

/** the card on screen at second `t` of the dive, and how far in or out it is (0 to 1: sliding in, 1 at rest, sliding out), or null */
export function cardAt(t: number): { index: number; slide: number; out: boolean } | null {
  for (let i = 0; i < CARD_WINDOWS.length; i++) {
    const [a, b] = CARD_WINDOWS[i]
    if (t >= a && t < b) {
      const sin = ease((t - a) / 0.6), sout = ease((b - t) / 0.6)
      return { index: i, slide: Math.min(sin, sout), out: sout < sin }
    }
  }
  return null
}

/**
 * The state of the intro. `t` is the second of the full dive (the short version runs the same dive faster) and `pv` follows it
 * continuously. When the dive reaches the atom the fall begins: a burst into the electron cloud, then a drift down to where play
 * begins (`u`, 0 to 1). Nothing waits for the player, and nothing in the zoom takes input; the first run's Skip button, or a tap
 * on the short version, ends it at once.
 */
export class Intro {
  readonly mode: IntroMode
  phase: IntroPhase
  /** the second of the full dive, and how far the dive is (0 to 2) */
  t = 0
  pv = 0
  /** the fall, 0 to 1 */
  u = 0
  /** set when the intro ended by a skip rather than by running out */
  skipped = false
  /** the metres across the screen's short side during the fall; the scene sets it from the camera */
  fallView = STOPS[2].view
  /** real seconds since the intro began */
  clock = 0
  /** the card on show (and how far in it is), for the overlay; null between cards and in the short version */
  card: { index: number; slide: number; out: boolean } | null = null
  private readonly fallS: number

  constructor(mode: IntroMode) {
    this.mode = mode
    this.fallS = mode === 'short' ? SHORT.fallS : FALL_S
    this.phase = mode === 'none' ? 'done' : 'zoom'
  }

  get done() {
    return this.phase === 'done'
  }

  /** the metres across the screen's short side right now: the counter's number */
  get viewMeters() {
    return this.phase === 'zoom' ? viewMetersAt(this.t) : this.fallView
  }

  /** a tap in the short version, or the skip button: straight to play */
  skip() {
    if (this.phase === 'done') return
    this.skipped = true
    this.phase = 'done'
    this.card = null
  }

  update(rdt: number) {
    if (this.phase === 'done') return
    this.clock += rdt
    if (this.phase === 'zoom') {
      this.t = Math.min(DIVE_S, this.t + rdt * (this.mode === 'short' ? DIVE_S / SHORT.zoomS : 1))
      if (this.t >= DIVE_S) this.phase = 'fall'
    } else {
      this.u = Math.min(1, this.u + rdt / this.fallS)
      if (this.u >= 1) this.phase = 'done'
    }
    this.sync()
  }

  /** jump to second `t` of the full intro (the dive, then the fall after `DIVE_S`): for scripted checks and screenshots */
  seek(t: number) {
    if (this.mode === 'none' || this.phase === 'done') return
    this.t = Math.min(DIVE_S, Math.max(0, t))
    this.u = Math.min(1, Math.max(0, (t - DIVE_S) / FALL_S))
    this.phase = t >= DIVE_S ? 'fall' : 'zoom'
    this.sync()
  }

  private sync() {
    this.pv = pvAt(this.t)
    this.card = this.mode === 'full' ? cardAt(this.phase === 'zoom' ? this.t : this.t + this.u * FALL_S) : null
  }
}
