import * as THREE from 'three'

/**
 * The winding path of a planet: a smooth curve on the ground (x, z) that runs through one stop per mission.
 * Pure geometry, no drawing, so it is unit tested. The path is sampled once; every question about it
 * (where is arc length s, which way does it point, how far is this point from it) is answered from the samples.
 *
 * Stops are spaced `SPACING` apart along +x and the curve bulges to alternating sides between them, like a
 * Mario world map. A tail runs behind the first stop and a longer one beyond the last, where the next missions will go.
 */
export const SPACING = 17
/** how far the curve bulges sideways between two stops */
export const SWAY = 5.2
const TAIL_BEFORE = 6
const TAIL_AFTER = 11

export interface PathSample {
  x: number
  z: number
  /** arc length from the start of the path */
  s: number
}

export interface PlanetPath {
  readonly samples: readonly PathSample[]
  /** total length */
  readonly length: number
  /** arc length of each stop, in mission order */
  readonly stopS: readonly number[]
  /** world position of each stop */
  readonly stops: readonly { x: number; z: number }[]
  /** position at arc length `s` (clamped to the path) */
  at(s: number): { x: number; z: number }
  /** unit direction of travel at `s` (toward larger s) */
  tangent(s: number): { x: number; z: number }
  /**
   * The nearest point on the path to (x, z): its distance and arc length. With `maxD`, a point farther than that
   * from the path is not searched for: it reports `d = maxD` and `s = 0` (the terrain only cares about the lane).
   */
  nearest(x: number, z: number, maxD?: number): { d: number; s: number }
}

/** The control points for `n` stops: the tail, each stop with two bulge points before the next, and the tail beyond. */
function controlPoints(n: number) {
  const pts: { x: number; z: number; stop: number }[] = []
  const stopZ = (i: number) => (i % 2 === 0 ? 2.4 : -2.4)
  pts.push({ x: -TAIL_BEFORE, z: stopZ(0) + 3.2, stop: -1 })
  for (let i = 0; i < n; i++) {
    pts.push({ x: i * SPACING, z: stopZ(i), stop: i })
    if (i < n - 1) {
      const dir = i % 2 === 0 ? -1 : 1 // leave a stop on the side it sits on, swing across, arrive from the other
      pts.push({ x: i * SPACING + SPACING * 0.3, z: stopZ(i) + dir * SWAY, stop: -1 })
      pts.push({ x: i * SPACING + SPACING * 0.7, z: stopZ(i + 1) - dir * SWAY, stop: -1 })
    }
  }
  const last = Math.max(0, n - 1)
  pts.push({ x: last * SPACING + TAIL_AFTER * 0.45, z: stopZ(last) + (last % 2 === 0 ? -1 : 1) * 3.4, stop: -1 })
  pts.push({ x: last * SPACING + TAIL_AFTER, z: stopZ(last) + (last % 2 === 0 ? -1 : 1) * 0.5, stop: -1 })
  return pts
}

/** Build the path for a chapter with `stopCount` missions (at least one). */
export function buildPath(stopCount: number): PlanetPath {
  const n = Math.max(1, Math.floor(stopCount))
  const ctl = controlPoints(n)
  const curve = new THREE.CatmullRomCurve3(ctl.map((p) => new THREE.Vector3(p.x, 0, p.z)), false, 'centripetal')
  // dense, even-in-t samples; arc length is accumulated along them
  const STEPS = 90 * (ctl.length - 1)
  const samples: PathSample[] = []
  const v = new THREE.Vector3()
  let s = 0
  for (let i = 0; i <= STEPS; i++) {
    curve.getPoint(i / STEPS, v)
    if (i > 0) s += Math.hypot(v.x - samples[i - 1].x, v.z - samples[i - 1].z)
    samples.push({ x: v.x, z: v.z, s })
  }
  // a stop is a control point, i.e. a whole multiple of 90 steps
  const stopS: number[] = []
  const stops: { x: number; z: number }[] = []
  ctl.forEach((p, k) => {
    if (p.stop < 0) return
    const sm = samples[k * 90]
    stopS[p.stop] = sm.s
    stops[p.stop] = { x: sm.x, z: sm.z }
  })

  const length = s
  const clampS = (q: number) => Math.min(length, Math.max(0, q))
  // index of the sample at or before s (binary search)
  const indexAt = (q: number) => {
    let lo = 0, hi = samples.length - 1
    while (lo < hi - 1) {
      const mid = (lo + hi) >> 1
      if (samples[mid].s <= q) lo = mid
      else hi = mid
    }
    return lo
  }
  const at = (q: number) => {
    const c = clampS(q)
    const i = indexAt(c)
    const a = samples[i], b = samples[Math.min(i + 1, samples.length - 1)]
    const k = b.s > a.s ? (c - a.s) / (b.s - a.s) : 0
    return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
  }
  const tangent = (q: number) => {
    const a = at(q - 0.4), b = at(q + 0.4)
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
  }
  // samples are bucketed in a grid so a query looks at a few cells, not the whole path
  const CELL = 2
  const cellKey = (cx: number, cz: number) => cx * 73856093 + cz * 19349663
  const grid = new Map<number, number[]>()
  samples.forEach((sm, i) => {
    const k = cellKey(Math.floor(sm.x / CELL), Math.floor(sm.z / CELL))
    const list = grid.get(k)
    if (list) list.push(i)
    else grid.set(k, [i])
  })
  const nearest = (x: number, z: number, maxD = Infinity) => {
    const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL)
    let bestI = -1, bestD = Infinity
    const maxRing = Number.isFinite(maxD) ? Math.ceil(maxD / CELL) + 1 : Infinity
    // widen the search ring by ring; anything in a ring beyond r is at least r * CELL away
    for (let r = 0; r <= maxRing; r++) {
      if (bestI >= 0 && bestD <= (r - 1) * CELL) break
      for (let gx = cx - r; gx <= cx + r; gx++)
        for (let gz = cz - r; gz <= cz + r; gz++) {
          if (Math.max(Math.abs(gx - cx), Math.abs(gz - cz)) !== r) continue
          const list = grid.get(cellKey(gx, gz))
          if (!list) continue
          for (const i of list) {
            const d = Math.hypot(x - samples[i].x, z - samples[i].z)
            if (d < bestD) {
              bestD = d
              bestI = i
            }
          }
        }
      if (r > 400) break // the path is far smaller than this; a guard against an endless search
    }
    if (bestI < 0 || bestD > maxD) return { d: maxD, s: 0 }
    // refine on the two segments around the best sample
    let outD = bestD, outS = samples[bestI].s
    for (const j of [bestI - 1, bestI]) {
      if (j < 0 || j >= samples.length - 1) continue
      const a = samples[j], b = samples[j + 1]
      const dx = b.x - a.x, dz = b.z - a.z
      const l2 = dx * dx + dz * dz
      const k = l2 > 0 ? Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0
      const d = Math.hypot(x - (a.x + dx * k), z - (a.z + dz * k))
      if (d < outD) {
        outD = d
        outS = a.s + (b.s - a.s) * k
      }
    }
    return { d: outD, s: outS }
  }
  return { samples, length, stopS, stops, at, tangent, nearest }
}
