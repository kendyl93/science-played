import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { FOV, frameCamera, YAW_LANDSCAPE, YAW_PORTRAIT } from './frame'
import { buildPath } from './path'

const WINDOWS: [number, number][] = [[390, 844], [360, 640], [430, 932], [768, 1024], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]]

/** The points the scene asks the framing to keep: each stop's pad, and the label and hero above it. */
function pointsFor(n: number) {
  const path = buildPath(n)
  const pts: { x: number; y: number; z: number }[] = []
  for (const s of path.stops) {
    for (const [dx, dz] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) pts.push({ x: s.x + dx, y: 0, z: s.z + dz })
    pts.push({ x: s.x, y: 5.2, z: s.z })
  }
  return { path, pts }
}

describe('planet camera framing', () => {
  for (const n of [1, 2, 5]) {
    it.each(WINDOWS)(`keeps ${n} stop(s) and their labels on screen at %i x %i`, (w, h) => {
      const { pts } = pointsFor(n)
      const margin = { left: 70, right: 70, top: 90, bottom: 70 }
      const pose = frameCamera({ points: pts, width: w, height: h, margin })
      const cam = new THREE.PerspectiveCamera(FOV, w / h, 0.5, 600)
      cam.position.copy(pose.position)
      cam.lookAt(pose.target)
      cam.updateMatrixWorld()
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert()
      const v = new THREE.Vector3()
      for (const p of pts) {
        v.set(p.x, p.y, p.z).project(cam)
        const px = (v.x * 0.5 + 0.5) * w, py = (-v.y * 0.5 + 0.5) * h
        expect(px).toBeGreaterThanOrEqual(margin.left - 1)
        expect(px).toBeLessThanOrEqual(w - margin.right + 1)
        expect(py).toBeGreaterThanOrEqual(margin.top - 1)
        expect(py).toBeLessThanOrEqual(h - margin.bottom + 1)
      }
    })
  }

  it('views the path from the front on landscape windows and from its start on portrait ones', () => {
    const { pts } = pointsFor(2)
    const m = { left: 50, right: 50, top: 80, bottom: 50 }
    expect(frameCamera({ points: pts, width: 1440, height: 900, margin: m }).yaw).toBe(YAW_LANDSCAPE)
    expect(frameCamera({ points: pts, width: 390, height: 844, margin: m }).yaw).toBe(YAW_PORTRAIT)
  })

  it('looks at the ground: the target sits at y = 0, the camera above it', () => {
    const { pts } = pointsFor(2)
    const pose = frameCamera({ points: pts, width: 1280, height: 720, margin: { left: 60, right: 60, top: 80, bottom: 60 } })
    expect(pose.target.y).toBe(0)
    expect(pose.position.y).toBeGreaterThan(5)
  })
})
