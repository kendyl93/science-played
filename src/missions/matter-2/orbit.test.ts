import * as THREE from 'three'
import { describe, expect, it } from 'vitest'
import { ELEVATION_RANGE, FIT, Orbit, framingDistance } from './orbit'

const make = (autoSpeed = 0.0335) => new Orbit({ azimuth: 0.62, elevation: 0.4, target: [0.6, 0.2, 0], autoSpeed })
const run = (o: Orbit, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) o.update(dt)
}

describe('orbit camera', () => {
  it('turns by itself, slowly: about one turn in three minutes', () => {
    const o = make()
    run(o, 10)
    expect(o.azimuth - 0.62).toBeCloseTo(0.0335 * 10, 2)
    expect((2 * Math.PI) / 0.0335).toBeGreaterThan(170)
  })

  it('does not turn by itself with reduced motion', () => {
    const o = make(0)
    run(o, 10)
    expect(o.azimuth).toBe(0.62)
  })

  it('follows a drag: right turns the scene with the pointer, down lifts the camera', () => {
    const o = make(0)
    o.begin()
    o.drag(100, 0, 0.1, 900)
    expect(o.azimuth).toBeLessThan(0.62)
    const el = o.elevation
    o.drag(0, 100, 0.1, 900)
    expect(o.elevation).toBeGreaterThan(el)
  })

  it('stops its own turn while a pointer is held', () => {
    const o = make()
    o.begin()
    const a = o.azimuth
    run(o, 5)
    expect(o.azimuth).toBe(a)
  })

  it('keeps going a little after a flick, then settles back to the slow turn', () => {
    const o = make()
    o.begin()
    for (let i = 0; i < 6; i++) o.drag(-20, 0, 1 / 60, 900)
    o.end()
    const a = o.azimuth
    run(o, 0.5)
    expect(o.azimuth - a).toBeGreaterThan(0.0335 * 0.5 * 2)
    // later, only the slow turn is left
    run(o, 5)
    const b = o.azimuth
    run(o, 1)
    expect(o.azimuth - b).toBeCloseTo(0.0335, 3)
  })

  it('a pointer held still is not a flick', () => {
    const o = make(0)
    o.begin()
    for (let i = 0; i < 6; i++) o.drag(-20, 0, 1 / 60, 900)
    run(o, 1)
    o.end()
    const a = o.azimuth
    run(o, 1)
    expect(Math.abs(o.azimuth - a)).toBeLessThan(0.01)
  })

  it('never looks straight down or up the axis', () => {
    const o = make(0)
    o.begin()
    o.drag(0, 100000, 1, 900)
    expect(o.elevation).toBe(ELEVATION_RANGE[1])
    o.drag(0, -200000, 1, 900)
    expect(o.elevation).toBe(ELEVATION_RANGE[0])
  })

  it('puts the camera at its distance from the target, looking at it', () => {
    const o = make()
    o.distance = 31
    const cam = new THREE.PerspectiveCamera()
    o.place(cam)
    const d = cam.position.distanceTo(new THREE.Vector3(...o.target))
    expect(d).toBeCloseTo(31, 6)
    cam.updateMatrixWorld()
    const toTarget = new THREE.Vector3(...o.target).sub(cam.position).normalize()
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion)
    expect(look.dot(toTarget)).toBeCloseTo(1, 6)
  })
})

describe('framing', () => {
  // the dust and the three dumbbells must fit the window at every shape: a laptop, a phone either way up, a tall tablet
  const FOV = 38
  const half = (aspect: number) => {
    const d = framingDistance(aspect, FOV), h = d * Math.tan((FOV * Math.PI) / 360)
    return { h, w: h * aspect }
  }
  it.each([
    ['laptop 1440x900', 1440 / 900],
    ['ultrawide', 21 / 9],
    ['phone portrait 390x844', 390 / 844],
    ['phone landscape 844x390', 844 / 390],
    ['tablet portrait 820x1180', 820 / 1180],
  ])('fits the atom on %s', (_, aspect) => {
    const { h, w } = half(aspect)
    expect(h).toBeGreaterThanOrEqual(FIT.h - 1e-9)
    expect(w).toBeGreaterThanOrEqual((aspect < 0.9 ? FIT.wNarrow : FIT.wWide) - 1e-9)
  })

  it('keeps a whole 2p lobe in a phone portrait view, whichever way it points', () => {
    // the lobe tips are 8.7 from the nucleus and the camera target is 0.6 off centre
    expect(half(390 / 844).w).toBeGreaterThan(8.7 + 0.6)
  })
})
