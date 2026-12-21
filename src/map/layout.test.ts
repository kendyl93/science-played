import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { FOV, LABEL_PX, SLOTS, layoutFor, reachOf } from './layout'

/** Project a world point through the map camera for a window of w x h and return pixels from the top-left. */
function projector(w: number, h: number) {
  const l = layoutFor(w / h, h)
  const cam = new THREE.PerspectiveCamera(FOV, w / h, 1, 700)
  cam.position.set(l.cx, l.cy, l.dist)
  cam.updateMatrixWorld()
  const v = new THREE.Vector3()
  const px = (x: number, y: number, z: number) => {
    v.set(x, y, z).project(cam)
    return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h }
  }
  return { l, px }
}

// iPhone portrait (390 x 844), a small phone, tablets, laptops, and wide desktops
const WINDOWS: [number, number][] = [[390, 844], [360, 640], [430, 932], [768, 1024], [820, 820], [1024, 768], [1280, 720], [1440, 900], [1920, 1080], [2560, 1080]]

describe('map layout', () => {
  it.each(WINDOWS)('frames all 5 planets and their labels at %i x %i', (w, h) => {
    const { l, px } = projector(w, h)
    const slots = l.orientation === 'landscape' ? SLOTS.landscape : SLOTS.portrait
    expect(l.placed).toHaveLength(5)
    l.placed.forEach((p, i) => {
      const k = p.r / slots[i].r // the depth scale applied to this planet
      const [side, up, down] = reachOf(slots[i]).map((x) => x * k)
      const left = px(p.x - side, p.y, p.z), right = px(p.x + side, p.y, p.z)
      const top = px(p.x, p.y + up, p.z), bottom = px(p.x, p.y - down, p.z)
      expect(left.x, `${p.id} left`).toBeGreaterThanOrEqual(0)
      expect(right.x, `${p.id} right`).toBeLessThanOrEqual(w)
      expect(top.y, `${p.id} top`).toBeGreaterThanOrEqual(0)
      // the label hangs below the planet, so it needs LABEL_PX of window under the planet's reach
      expect(bottom.y + LABEL_PX, `${p.id} label`).toBeLessThanOrEqual(h)
    })
  })

  it('uses the tall arrangement on a phone and the wide one on a desktop', () => {
    expect(layoutFor(390 / 844, 844).orientation).toBe('portrait')
    expect(layoutFor(1440 / 900, 900).orientation).toBe('landscape')
  })

  it('keeps the planets apart (no two discs overlap)', () => {
    for (const [w, h] of WINDOWS) {
      const { placed } = layoutFor(w / h, h)
      // compare as seen from the camera: positions and radii scaled to the focal plane
      const l = layoutFor(w / h, h)
      const seen = placed.map((p) => {
        const k = l.dist / (l.dist - p.z)
        return { id: p.id, x: (p.x - l.cx) * k, y: (p.y - l.cy) * k, r: p.r * k }
      })
      for (let i = 0; i < seen.length; i++)
        for (let j = i + 1; j < seen.length; j++) {
          const d = Math.hypot(seen[i].x - seen[j].x, seen[i].y - seen[j].y)
          expect(d, `${seen[i].id} / ${seen[j].id} at ${w}x${h}`).toBeGreaterThan(seen[i].r + seen[j].r)
        }
    }
  })

  it('keeps Matter, the lit chapter, the biggest planet on screen', () => {
    for (const [w, h] of WINDOWS) {
      const { placed } = layoutFor(w / h, h)
      const l = layoutFor(w / h, h)
      const apparent = placed.map((p) => ({ id: p.id, r: p.r * (l.dist / (l.dist - p.z)) }))
      const biggest = apparent.reduce((a, b) => (b.r > a.r ? b : a))
      expect(biggest.id).toBe('matter')
    }
  })
})
