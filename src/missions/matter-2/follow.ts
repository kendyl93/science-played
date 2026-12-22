import type { PerspectiveCamera } from 'three'
import type { Vec3 } from './sim/atom'

/** how far the view may look up or down: never straight along the vertical axis */
export const PITCH_RANGE: [number, number] = [-1.15, 1.15]
/** a drag across the full height of the view turns it this many radians */
const TURN_PER_VIEW_HEIGHT = Math.PI * 2 * 0.6
/** the camera's follow speeds, per second: it trails Tardi a little, and its aim a little less */
const POS_RATE = 4.2
const LOOK_RATE = 7.5
/** how fast the view swings toward a destination it is helping with, per second */
const AIM_RATE = 2.2
/** the view does not help for this long after the player last turned it, seconds */
const AIM_HOLD = 1.4
/** the camera never sits closer than this to the nucleus, so a flight through it is not blocked by a big blue sphere */
const NUCLEUS_CLEAR = 2.7
/** how far ahead of Tardi the camera looks, game units, and how far above it the camera rides (a share of the distance) */
const AHEAD = 3.4
const LIFT = 0.3
/** the zoom (wheel) range, as a share of the base distance */
const ZOOM_RANGE: [number, number] = [0.62, 1.7]

/** What the camera is asked to frame this frame. */
export interface Frame {
  /** a point to look toward as well as at Tardi (the nucleus), and how strongly (0 to 1); also pulls the camera back to take it in */
  focus?: Vec3 | null
  w?: number
  /** a destination the view should swing to face (the nucleus or an orbital Tardi is carrying something to, or where it is flying) */
  aim?: Vec3 | null
  /** the camera goes back by this factor, and rides higher by `rise` game units (the fall's high, wide start) */
  stretch?: number
  rise?: number
}

/** the field of view and the base distance for a window: a narrow (phone portrait) window gets a wider lens and a longer lead, so Tardi and what is around it fit across */
export function viewFor(aspect: number): { fov: number; distance: number } {
  const narrow = Math.min(1, Math.max(0, (0.95 - aspect) / 0.5))
  return { fov: 40 + 22 * narrow, distance: 9 + 1.6 * narrow }
}

const wrapPi = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/**
 * The follow camera: it sits behind and a little above Tardi and trails it smoothly. `yaw` and `pitch` are the direction the
 * view looks (pitch up is positive); the camera sits back along that direction, so what is ahead of Tardi is what the player sees.
 * A drag turns the view, the keys and the stick move Tardi along it, and when Tardi carries something near its destination the
 * view swings to face it. Plain numbers, no DOM: the stage feeds it drags, the game calls `update` each frame, the scene calls `place`.
 */
export class Follow {
  /** the heading: 0 looks down -z, and a larger yaw turns left */
  yaw: number
  pitch: number
  /** set by the scene from the window size, see `viewFor` */
  distance = 9
  /** where the camera is and what it looks at, smoothed */
  readonly pos: Vec3 = [0, 0, 0]
  readonly look: Vec3 = [0, 0, 0]
  dragging = false
  private zoomK = 1
  private since = 99
  private fresh = true

  constructor(o: { yaw: number; pitch: number }) {
    this.yaw = o.yaw
    this.pitch = o.pitch
  }

  /** the way the view looks, a unit vector (pitch included): forward is this */
  forward(): Vec3 {
    const c = Math.cos(this.pitch)
    return [-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c]
  }
  /** the player's right, level */
  right(): Vec3 {
    return [Math.cos(this.yaw), 0, -Math.sin(this.yaw)]
  }

  /** A pointer went down to look around. */
  begin() {
    this.dragging = true
  }
  /** The pointer moved `dx`, `dy` pixels on a view `viewHeight` tall: the view turns the way the pointer goes (right looks right, up looks up). */
  drag(dx: number, dy: number, viewHeight: number) {
    const k = TURN_PER_VIEW_HEIGHT / Math.max(1, viewHeight)
    this.yaw = wrapPi(this.yaw - dx * k)
    this.pitch = clamp(this.pitch - dy * k, PITCH_RANGE[0], PITCH_RANGE[1])
  }
  end() {
    this.dragging = false
  }
  /** a wheel step: the camera comes closer or goes back */
  zoom(deltaY: number) {
    this.zoomK = clamp(this.zoomK * Math.exp(deltaY * 0.0012), ZOOM_RANGE[0], ZOOM_RANGE[1])
  }
  /** the next `update` puts the camera exactly where it belongs, with no trailing (a restart, the end of the fall) */
  snap() {
    this.fresh = true
  }

  /** One frame: follow Tardi at `at`, framing what `frame` asks for. */
  update(dt: number, at: Vec3, frame: Frame = {}) {
    this.since = this.dragging ? 0 : this.since + dt
    const w = clamp(frame.w ?? 0, 0, 1)
    if (frame.aim && !this.dragging && this.since > AIM_HOLD) {
      const dx = frame.aim[0] - at[0], dy = frame.aim[1] - at[1], dz = frame.aim[2] - at[2], flat = Math.hypot(dx, dz)
      if (flat > 0.8) {
        const k = 1 - Math.exp(-AIM_RATE * dt)
        this.yaw = wrapPi(this.yaw + wrapPi(Math.atan2(-dx, -dz) - this.yaw) * k)
        this.pitch += (clamp(Math.atan2(dy, flat), -0.6, 0.6) - this.pitch) * k * 0.6
      }
    }
    const D = this.distance * this.zoomK * (1 + 0.3 * w) * (frame.stretch ?? 1), H = this.forward()
    const cam: Vec3 = [at[0] - H[0] * D, at[1] - H[1] * D + D * LIFT + 1.4 * w + (frame.rise ?? 0), at[2] - H[2] * D]
    const look: Vec3 = [at[0] + H[0] * AHEAD, at[1] + H[1] * AHEAD + 0.5, at[2] + H[2] * AHEAD]
    if (frame.focus && w > 0) for (let i = 0; i < 3; i++) look[i] += (frame.focus[i] - look[i]) * 0.5 * w
    // stay out of the nucleus
    const r = Math.hypot(cam[0], cam[1], cam[2])
    if (r < NUCLEUS_CLEAR) {
      if (r < 1e-3) cam[1] = NUCLEUS_CLEAR
      else for (let i = 0; i < 3; i++) cam[i] *= NUCLEUS_CLEAR / r
    }
    if (this.fresh) {
      this.fresh = false
      for (let i = 0; i < 3; i++) {
        this.pos[i] = cam[i]
        this.look[i] = look[i]
      }
      return
    }
    const kp = 1 - Math.exp(-POS_RATE * dt), kl = 1 - Math.exp(-LOOK_RATE * dt)
    for (let i = 0; i < 3; i++) {
      this.pos[i] += (cam[i] - this.pos[i]) * kp
      this.look[i] += (look[i] - this.look[i]) * kl
    }
  }

  place(camera: PerspectiveCamera) {
    camera.position.set(this.pos[0], this.pos[1], this.pos[2])
    camera.lookAt(this.look[0], this.look[1], this.look[2])
  }
}
