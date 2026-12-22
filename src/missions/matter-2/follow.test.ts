import { describe, expect, it } from 'vitest'
import { Follow, PITCH_RANGE, viewFor } from './follow'

const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const len = (a: number[]) => Math.hypot(a[0], a[1], a[2])
const run = (f: Follow, secs: number, at: [number, number, number], frame = {}) => {
  for (let i = 0; i < secs * 60; i++) f.update(1 / 60, at, frame)
}

describe('the view: forward and right', () => {
  it('yaw 0, pitch 0 looks down -z, with right along +x', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    expect(f.forward()[2]).toBeCloseTo(-1, 9)
    expect(f.right()[0]).toBeCloseTo(1, 9)
  })
  it('forward is a unit vector, right is level and square to it, at any heading', () => {
    for (const yaw of [-3, -1, 0, 0.7, 2.5]) {
      for (const pitch of [-1, 0, 0.6]) {
        const f = new Follow({ yaw, pitch })
        expect(len(f.forward())).toBeCloseTo(1, 9)
        expect(len(f.right())).toBeCloseTo(1, 9)
        expect(f.right()[1]).toBe(0)
        expect(dot(f.forward(), f.right())).toBeCloseTo(0, 9)
      }
    }
  })
  it('pitch up looks up', () => {
    expect(new Follow({ yaw: 0, pitch: 0.5 }).forward()[1]).toBeGreaterThan(0)
    expect(new Follow({ yaw: 0, pitch: -0.5 }).forward()[1]).toBeLessThan(0)
  })
})

describe('dragging turns the view', () => {
  it('right looks right: a drag to the right turns toward +x', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.begin()
    f.drag(120, 0, 800)
    expect(f.forward()[0]).toBeGreaterThan(0)
  })
  it('up looks up', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.drag(0, -80, 800)
    expect(f.forward()[1]).toBeGreaterThan(0)
  })
  it('the pitch never goes past its range', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.drag(0, -99999, 800)
    expect(f.pitch).toBe(PITCH_RANGE[1])
    f.drag(0, 99999, 800)
    expect(f.pitch).toBe(PITCH_RANGE[0])
  })
  it('a full-height drag turns the view a bit more than a third of a turn', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.drag(800, 0, 800)
    expect(Math.abs(f.yaw)).toBeGreaterThan(1.5)
  })
  it('begin and end mark the drag', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.begin()
    expect(f.dragging).toBe(true)
    f.end()
    expect(f.dragging).toBe(false)
  })
})

describe('the follow camera', () => {
  it('sits behind and a little above Tardi, looking where Tardi looks', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.update(1 / 60, [0, 0, 0])
    // looking down -z: the camera is at +z, above
    expect(f.pos[2]).toBeGreaterThan(5)
    expect(f.pos[1]).toBeGreaterThan(0)
    expect(f.look[2]).toBeLessThan(0)
  })
  it('trails a moving Tardi, and catches up when it stops', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.update(1 / 60, [20, 0, 0])
    f.update(1 / 60, [20, 0, 0])
    const settled = f.pos[0]
    f.update(1 / 60, [30, 0, 0])
    expect(f.pos[0]).toBeGreaterThan(settled)
    expect(f.pos[0]).toBeLessThan(30)
    run(f, 4, [30, 0, 0])
    expect(f.pos[0]).toBeCloseTo(30, 1)
  })
  it('snap puts it in place at once', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.update(1 / 60, [0, 0, 0])
    f.snap()
    f.update(1 / 60, [40, 0, 0])
    expect(f.pos[0]).toBeCloseTo(40, 6)
  })
  it('the wheel moves it closer or farther, within a range', () => {
    const near = new Follow({ yaw: 0, pitch: 0 }), far = new Follow({ yaw: 0, pitch: 0 }), mid = new Follow({ yaw: 0, pitch: 0 })
    for (let i = 0; i < 40; i++) near.zoom(-100)
    for (let i = 0; i < 40; i++) far.zoom(100)
    for (const f of [near, far, mid]) f.update(1 / 60, [0, 0, 0])
    expect(near.pos[2]).toBeLessThan(mid.pos[2])
    expect(far.pos[2]).toBeGreaterThan(mid.pos[2])
    expect(far.pos[2] / mid.pos[2]).toBeLessThan(1.8)
    expect(near.pos[2] / mid.pos[2]).toBeGreaterThan(0.55)
  })
  it('never sits closer than 2.7 to the nucleus, whatever Tardi does', () => {
    const f = new Follow({ yaw: 0.3, pitch: 0.2 })
    for (const at of [[0, 0, 0], [0.5, 0, 0], [0, 0, -2.8], [2.8, 0, 0]] as [number, number, number][]) {
      f.snap()
      f.update(1 / 60, at)
      expect(len([...f.pos])).toBeGreaterThanOrEqual(2.7 - 1e-9)
    }
  })
  it('stretch and rise take it farther back and higher', () => {
    const a = new Follow({ yaw: 0, pitch: 0 }), b = new Follow({ yaw: 0, pitch: 0 })
    a.update(1 / 60, [0, 0, 0])
    b.update(1 / 60, [0, 0, 0], { stretch: 1.5, rise: 3 })
    expect(b.pos[2]).toBeGreaterThan(a.pos[2])
    expect(b.pos[1]).toBeGreaterThan(a.pos[1] + 3)
  })
})

describe('the view helps toward a destination', () => {
  it('swings to face an aim, after a pause that follows a drag', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    // the aim is to the right of where it looks (+x)
    const at: [number, number, number] = [0, 0, 0], aim: [number, number, number] = [20, 0, 0]
    f.begin()
    run(f, 0.5, at, { aim })
    f.end()
    const turned = f.yaw
    // held for a moment after the drag
    run(f, 1, at, { aim })
    expect(f.yaw).toBeCloseTo(turned, 6)
    run(f, 6, at, { aim })
    expect(f.forward()[0]).toBeGreaterThan(0.9)
  })
  it('does not help while the player is dragging', () => {
    const f = new Follow({ yaw: 0, pitch: 0 })
    f.begin()
    run(f, 5, [0, 0, 0], { aim: [20, 0, 0] })
    expect(f.yaw).toBe(0)
  })
  it('does nothing when the aim is right above or below Tardi', () => {
    const f = new Follow({ yaw: 0.4, pitch: 0 })
    run(f, 5, [0, 0, 0], { aim: [0.2, 9, 0] })
    expect(f.yaw).toBeCloseTo(0.4, 6)
  })
})

describe('the lens', () => {
  it('a phone in portrait gets a wider lens and a longer lead than a desktop window', () => {
    const wide = viewFor(1440 / 900), narrow = viewFor(390 / 844)
    expect(narrow.fov).toBeGreaterThan(wide.fov)
    expect(narrow.distance).toBeGreaterThan(wide.distance)
    expect(wide.fov).toBeCloseTo(40, 9)
  })
})
