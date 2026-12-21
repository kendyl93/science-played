import * as THREE from 'three'

/**
 * Where the planet view's camera goes so that every stop, its label and the hero are on screen.
 * The camera looks down at the ground from a fixed tilt. Landscape windows view the path from the front (it runs
 * left to right); portrait windows view it from its start (it runs up the screen). Pure maths, unit tested.
 */
export const FOV = 36
/** how far the camera looks down, in radians above the horizon */
export const TILT = 0.74
export const YAW_LANDSCAPE = 0
export const YAW_PORTRAIT = -Math.PI / 2

export interface FrameInput {
  /** world points that must be on screen */
  points: readonly { x: number; y: number; z: number }[]
  width: number
  height: number
  /** keep-clear margins in CSS pixels */
  margin: { left: number; right: number; top: number; bottom: number }
}

export interface FramePose {
  yaw: number
  target: THREE.Vector3
  dist: number
  position: THREE.Vector3
}

/** The camera position for a look-at `target`, at `dist` away, on the side `yaw` points to. */
export function poseAt(target: THREE.Vector3, dist: number, yaw: number): THREE.Vector3 {
  return new THREE.Vector3(
    target.x + dist * Math.sin(yaw) * Math.cos(TILT),
    target.y + dist * Math.sin(TILT),
    target.z + dist * Math.cos(yaw) * Math.cos(TILT),
  )
}

export function frameCamera({ points, width, height, margin }: FrameInput): FramePose {
  const aspect = width / height
  const yaw = aspect < 1 ? YAW_PORTRAIT : YAW_LANDSCAPE
  const cam = new THREE.PerspectiveCamera(FOV, aspect, 0.5, 600)
  const v = new THREE.Vector3()
  // the allowed window in NDC
  const lo = { x: -1 + (2 * margin.left) / width, y: -1 + (2 * margin.bottom) / height }
  const hi = { x: 1 - (2 * margin.right) / width, y: 1 - (2 * margin.top) / height }
  const target = new THREE.Vector3()
  for (const p of points) target.add(v.set(p.x, 0, p.z))
  target.multiplyScalar(1 / Math.max(1, points.length))

  const project = (dist: number) => {
    cam.position.copy(poseAt(target, dist, yaw))
    cam.lookAt(target)
    cam.updateMatrixWorld()
    cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
    for (const p of points) {
      v.set(p.x, p.y, p.z).project(cam)
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x)
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y)
    }
    return { minX, maxX, minY, maxY }
  }
  const fits = (dist: number) => {
    const b = project(dist)
    return b.minX >= lo.x && b.maxX <= hi.x && b.minY >= lo.y && b.maxY <= hi.y
  }

  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
  const away = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
  const halfH = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
  let dist = 60
  for (let pass = 0; pass < 4; pass++) {
    // the smallest distance that fits (bisection: fitting is monotone in distance)
    let a = 6, b = 400
    for (let i = 0; i < 28; i++) {
      const mid = (a + b) / 2
      if (fits(mid)) b = mid
      else a = mid
    }
    dist = b
    // then slide the target so the points sit in the middle of the allowed window
    const bb = project(dist)
    const dx = (bb.minX + bb.maxX) / 2 - (lo.x + hi.x) / 2
    const dy = (bb.minY + bb.maxY) / 2 - (lo.y + hi.y) / 2
    target.addScaledVector(right, dx * dist * halfH * aspect)
    target.addScaledVector(away, (dy * dist * halfH) / Math.sin(TILT))
  }
  // a hair of slack so rounding never pushes a point off the edge
  dist *= 1.004
  return { yaw, target, dist, position: poseAt(target, dist, yaw) }
}
