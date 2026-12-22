import type { PerspectiveCamera } from 'three'

export interface OrbitOptions {
  /** radians around the vertical axis */
  azimuth: number
  /** radians above the horizon (negative looks up from below) */
  elevation: number
  /** the point the camera circles */
  target: [number, number, number]
  /** radians per second the view turns by itself; 0 for none */
  autoSpeed: number
}

/** how far the camera may look up or down: 3/4 views, never straight along the axis */
export const ELEVATION_RANGE: [number, number] = [-1.03, 1.22]
/** a drag across the full height of the view turns it this many radians (the same feel as three's OrbitControls at 0.6) */
const TURN_PER_VIEW_HEIGHT = Math.PI * 2 * 0.6
/** how fast a flick fades once the finger lifts, per second */
const INERTIA_DECAY = 4

/**
 * The 3/4 view that slowly turns around the atom and can be dragged to orbit. Plain numbers, no DOM: the stage feeds it
 * pointer drags and calls `update` every frame; the scene calls `place` to aim the camera.
 */
export class Orbit {
  azimuth: number
  elevation: number
  /** set by the scene from the window size, see `framingDistance` */
  distance = 30
  readonly target: [number, number, number]
  autoSpeed: number
  dragging = false
  private vAz = 0
  private vEl = 0

  constructor(o: OrbitOptions) {
    this.azimuth = o.azimuth
    this.elevation = o.elevation
    this.target = [...o.target]
    this.autoSpeed = o.autoSpeed
  }

  /** A pointer went down: the view stops turning by itself while it is held. */
  begin() {
    this.dragging = true
    this.vAz = this.vEl = 0
  }

  /** The pointer moved `dx`, `dy` pixels in `dt` seconds on a view `viewHeight` pixels tall. The scene follows the pointer. */
  drag(dx: number, dy: number, dt: number, viewHeight: number) {
    const k = TURN_PER_VIEW_HEIGHT / Math.max(1, viewHeight)
    const dAz = -dx * k, dEl = dy * k
    this.azimuth += dAz
    this.elevation = clampElevation(this.elevation + dEl)
    // remember how fast it moved, so a flick keeps turning after release
    const s = Math.max(dt, 1 / 240), mix = 0.5
    this.vAz += (dAz / s - this.vAz) * mix
    this.vEl += (dEl / s - this.vEl) * mix
  }

  /** The pointer lifted: the flick fades out and the slow turn resumes. */
  end() {
    this.dragging = false
  }

  update(dt: number) {
    const fade = Math.exp(-dt * (this.dragging ? 12 : INERTIA_DECAY))
    if (this.dragging) {
      // a pointer held still is not a flick
      this.vAz *= fade
      this.vEl *= fade
      return
    }
    this.azimuth += (this.vAz + this.autoSpeed) * dt
    this.elevation = clampElevation(this.elevation + this.vEl * dt)
    this.vAz *= fade
    this.vEl *= fade
  }

  /** Where the camera sits: `distance` from the target, in the direction the angles give. */
  position(): [number, number, number] {
    const ce = Math.cos(this.elevation)
    return [
      this.target[0] + this.distance * Math.sin(this.azimuth) * ce,
      this.target[1] + this.distance * Math.sin(this.elevation),
      this.target[2] + this.distance * Math.cos(this.azimuth) * ce,
    ]
  }

  place(camera: PerspectiveCamera) {
    camera.position.set(...this.position())
    camera.lookAt(...this.target)
  }
}

const clampElevation = (e: number) => Math.min(ELEVATION_RANGE[1], Math.max(ELEVATION_RANGE[0], e))

/**
 * What must fit in the view around the target: half-heights and half-widths in game units, wide window and narrow (phone
 * portrait). A 2p lobe reaches 8.7 from the nucleus, and the target sits 0.6 off centre, so a narrow view needs 9.4.
 */
export const FIT = { h: 10.8, wWide: 13, wNarrow: 9.4 }

/** How far back the camera sits so the atom's dust and its three dumbbells fit the window, whatever its shape. */
export function framingDistance(aspect: number, fovDeg: number) {
  const tanH = Math.tan((fovDeg * Math.PI) / 360)
  const w = aspect < 0.9 ? FIT.wNarrow : FIT.wWide
  return Math.max(FIT.h / tanH, w / (tanH * aspect))
}
