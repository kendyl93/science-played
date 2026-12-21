import type { ChapterId } from '../data/chapters'

/**
 * Where the 5 chapter planets sit on the map, and how far back the camera goes so all of them
 * (and their labels) are on screen. Pure maths, so it is unit tested.
 *
 * Two arrangements are defined: a wide zigzag for landscape and a tall zigzag for portrait phones.
 * `layoutFor` fits both to the window and keeps the one that makes the planets bigger.
 *
 * Slots are written as they should *look* (position and radius on the focal plane, z = 0). A slot with a
 * depth `z` is then moved along the line of sight and scaled, so it looks the same but sits nearer or
 * farther (parallax and fog do the rest).
 */

/** vertical field of view in degrees: a long lens keeps the planets round at the screen edges */
export const FOV = 26
const TAN = Math.tan((FOV * Math.PI) / 360)

/** height in CSS pixels reserved under a planet for its label */
export const LABEL_PX = 48
const PAD_X = 0.03
const PAD_TOP = 0.04
const PAD_BOTTOM = 0.05

export interface Slot {
  id: ChapterId
  x: number
  y: number
  /** depth: positive is nearer the camera */
  z: number
  r: number
  /** how far the planet's visuals reach, in radii: [sideways, up, down] (Space has a ring and a moon) */
  reach: readonly [number, number, number]
}

const R: readonly [number, number, number] = [1.2, 1.2, 1.2]
const RINGED: readonly [number, number, number] = [2.75, 1.5, 1.5]

const LANDSCAPE: readonly Slot[] = [
  { id: 'matter', x: -10.4, y: -3.8, z: 3, r: 3.3, reach: R },
  { id: 'energy', x: -5.2, y: 4.2, z: -5, r: 2.1, reach: R },
  { id: 'life', x: 0, y: -4, z: -1, r: 2.5, reach: R },
  { id: 'space', x: 5.2, y: 4, z: -7, r: 2, reach: RINGED },
  { id: 'earth', x: 10.4, y: -3.6, z: -3, r: 2.6, reach: R },
]

const PORTRAIT: readonly Slot[] = [
  { id: 'matter', x: -1.8, y: 9.6, z: 3, r: 2.7, reach: R },
  { id: 'energy', x: 3.3, y: 4.4, z: -5, r: 1.8, reach: R },
  { id: 'life', x: -2.4, y: -0.7, z: -1, r: 2.2, reach: R },
  { id: 'space', x: 2.7, y: -5.4, z: -7, r: 1.8, reach: [2.4, 1.5, 1.5] },
  { id: 'earth', x: -2, y: -10.8, z: -3, r: 2.2, reach: R },
]

export interface Placed {
  id: ChapterId
  /** world position and radius */
  x: number
  y: number
  z: number
  r: number
}

export interface MapLayout {
  placed: Placed[]
  /** the camera looks straight down -z from (cx, cy, dist) */
  cx: number
  cy: number
  dist: number
  /** world height visible on the focal plane */
  viewH: number
  orientation: 'landscape' | 'portrait'
}

function fit(slots: readonly Slot[], aspect: number, heightPx: number, orientation: MapLayout['orientation']): MapLayout {
  let left = Infinity, right = -Infinity, top = -Infinity, bottom = Infinity
  for (const s of slots) {
    left = Math.min(left, s.x - s.reach[0] * s.r)
    right = Math.max(right, s.x + s.reach[0] * s.r)
    top = Math.max(top, s.y + s.reach[1] * s.r)
    bottom = Math.min(bottom, s.y - s.reach[2] * s.r)
  }
  const labelFrac = LABEL_PX / heightPx
  const byHeight = (top - bottom) / (1 - PAD_TOP - PAD_BOTTOM - labelFrac)
  const byWidth = (right - left) / (aspect * (1 - 2 * PAD_X))
  const viewH = Math.max(byHeight, byWidth)
  const labelWorld = labelFrac * viewH
  const cx = (left + right) / 2
  const cy = (top + PAD_TOP * viewH + (bottom - labelWorld - PAD_BOTTOM * viewH)) / 2
  const dist = viewH / 2 / TAN
  const placed = slots.map((s) => {
    const k = (dist - s.z) / dist
    return { id: s.id, x: cx + (s.x - cx) * k, y: cy + (s.y - cy) * k, z: s.z, r: s.r * k }
  })
  return { placed, cx, cy, dist, viewH, orientation }
}

/** Fit the map to a window of `aspect` (width / height) and `heightPx` CSS pixels. */
export function layoutFor(aspect: number, heightPx: number): MapLayout {
  const h = Math.max(heightPx, 240)
  const wide = fit(LANDSCAPE, aspect, h, 'landscape')
  const tall = fit(PORTRAIT, aspect, h, 'portrait')
  return tall.viewH < wide.viewH ? tall : wide
}

/** The slots' reach, for tests: how far from the centre each planet's visuals extend, in world units. */
export function reachOf(slot: Slot) {
  return slot.reach.map((k) => k * slot.r)
}

export const SLOTS = { landscape: LANDSCAPE, portrait: PORTRAIT }
