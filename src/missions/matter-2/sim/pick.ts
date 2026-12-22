import { ORBITAL_IDS, type OrbitalId, type Vec3 } from './atom'
import { orbitalAnchors, orbitalScore, type Forge, type Target } from './forge'

/** Where a world point lands on screen, in CSS pixels, and how far in front of the camera it is; null when it is behind. */
export type Projector = (p: Vec3) => [number, number, number] | null

/** A ray through a screen point: where it starts and its unit direction. */
export interface Ray {
  o: Vec3
  d: Vec3
}
/** The ray through screen point (sx, sy), in CSS pixels; null when there is no camera to ask. */
export type Caster = (sx: number, sy: number) => Ray | null

export type Pick = { type: 'particle'; id: number } | { type: 'nucleus' } | { type: 'orbital'; id: OrbitalId; pos: Vec3 }

/** how close a tap must land to a thing, in CSS pixels: a finger is wide */
export const TAP_REACH = 34

const anchors = Object.fromEntries(ORBITAL_IDS.map((id) => [id, orbitalAnchors(id)])) as Record<OrbitalId, Vec3[]>

/**
 * The orbital a ray goes through, and the point of it that fits best: march along the ray and keep, for each orbital, the sample
 * that sits deepest in its dust. The orbital whose best sample is deepest wins (a little less for one farther along the ray).
 * This is what makes the whole of an orbital tappable, however near the camera is.
 */
export function rayOrbital(ray: Ray): { id: OrbitalId; pos: Vec3 } | null {
  let best: { id: OrbitalId; pos: Vec3; v: number } | null = null
  for (let t = 0.4; t < 48; t += 0.2) {
    const p: Vec3 = [ray.o[0] + ray.d[0] * t, ray.o[1] + ray.d[1] * t, ray.o[2] + ray.d[2] * t]
    if (Math.hypot(p[0], p[1], p[2]) > 16) continue
    for (const id of ORBITAL_IDS) {
      const sc = orbitalScore(id, p)
      if (sc > 0.8) continue
      const v = sc + t * 0.004
      if (!best || v < best.v) best = { id, pos: p, v }
    }
  }
  return best ? { id: best.id, pos: best.pos } : null
}

/**
 * What a tap at screen point (sx, sy) means. A free particle wins, then the nucleus, then the nearest orbital (on an
 * orbital, the point of it nearest the camera under the finger). Null for empty space. This is about the screen, not
 * the 3D scene, so a drag that ends on a thing is for the caller to rule out.
 */
export function pickAt(forge: Forge, project: Projector, sx: number, sy: number, reach = TAP_REACH, cast?: Caster): Pick | null {
  const d2 = (q: [number, number, number]) => Math.hypot(q[0] - sx, q[1] - sy)
  let best: { id: number; d: number; z: number } | null = null
  for (const p of forge.particles) {
    if (p.state !== 'drift') continue
    const q = project(p.pos)
    if (!q) continue
    // a particle is small on screen; give it the finger's width
    const d = d2(q)
    if (d <= reach && (!best || d < best.d)) best = { id: p.id, d, z: q[2] }
  }
  if (best) return { type: 'particle', id: best.id }

  const c = project([0, 0, 0])
  if (c) {
    // the nucleus: as wide on screen as it is in the world (about 2.4 units), and never narrower than a finger
    const edge = [[2.4, 0, 0], [0, 2.4, 0], [0, 0, 2.4]].map((v) => project(v as Vec3)).filter((q): q is [number, number, number] => !!q)
    const rad = Math.max(reach + 8, ...edge.map((q) => Math.hypot(q[0] - c[0], q[1] - c[1])))
    if (d2(c) <= rad) return { type: 'nucleus' }
  }

  // with a camera to cast a ray from, the whole of an orbital's cloud is tappable
  const ray = cast?.(sx, sy)
  const through = ray ? rayOrbital(ray) : null
  if (through) return { type: 'orbital', id: through.id, pos: through.pos }

  let hit: { id: OrbitalId; d: number } | null = null
  for (const id of ORBITAL_IDS)
    for (const a of anchors[id]) {
      const q = project(a)
      if (!q) continue
      const d = d2(q)
      if (d <= reach && (!hit || d < hit.d)) hit = { id, d }
    }
  if (!hit) return null
  // on the orbital the finger found, the anchor nearest the camera among those under it
  let pos: Vec3 | null = null, z = Infinity
  for (const a of anchors[hit.id]) {
    const q = project(a)
    if (q && d2(q) <= reach && q[2] < z) {
      z = q[2]
      pos = a
    }
  }
  return { type: 'orbital', id: hit.id, pos: pos! }
}

/** Send Tardi where a tap pointed. Returns false when there is nothing there or Tardi cannot go (a tun, or the run is won). */
export function flyTo(forge: Forge, pick: Pick | null): boolean {
  if (!pick) return false
  if (pick.type === 'particle') return forge.flyToParticle(pick.id)
  if (pick.type === 'nucleus') return forge.flyToNucleus()
  return forge.flyToOrbital(pick.id, pick.pos)
}

export type { Target }
