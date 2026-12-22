import type { Rng } from '../../../look/util'

/**
 * The atom of Matter 2 as plain data and samplers: which orbitals exist, how a speck of an orbital's probability
 * dust is placed, and how a nucleus packs. The scene draws from this; the forge rules (session 2) will build on it.
 * Sizes are game units, scaled up from hydrogen-like densities so that the three 2p dumbbells read.
 */
export type Vec3 = [number, number, number]

/** 1s, 2s and the three 2p dumbbells, in the order they fill: from the nucleus out. */
export type OrbitalId = 's1' | 's2' | 'px' | 'py' | 'pz'

export interface OrbitalDef {
  id: OrbitalId
  /** as the book writes it */
  name: string
  kind: 's' | 'p'
  /** the p dumbbell's axis; null for the s spheres */
  axis: Vec3 | null
}

export const ORBITALS: readonly OrbitalDef[] = [
  { id: 's1', name: '1s', kind: 's', axis: null },
  { id: 's2', name: '2s', kind: 's', axis: null },
  { id: 'px', name: '2p (x)', kind: 'p', axis: [1, 0, 0] },
  { id: 'py', name: '2p (y)', kind: 'p', axis: [0, 1, 0] },
  { id: 'pz', name: '2p (z)', kind: 'p', axis: [0, 0, 1] },
]
export const ORBITAL_IDS = ORBITALS.map((o) => o.id)
/** every orbital holds at most two electrons */
export const ORBITAL_CAPACITY = 2

/** Carbon-12: 6 protons, 6 neutrons, 6 electrons (1s², 2s², and one each in two of the 2p, as Hund's rule has it). */
export const CARBON = { symbol: 'C', protons: 6, neutrons: 6, electrons: ['s1', 's1', 's2', 's2', 'px', 'py'] as OrbitalId[] }

/** radius of one proton or neutron sphere */
export const NUCLEON_R = 0.44

const A1 = 2.5 // 1s: radial density r² e^(-2r/a), peak at a
const A2 = 1.86 // 2s: r² (2 - r/a)² e^(-r/a), outer peak near 5.24a
const AP = 1.25 // 2p: r⁴ e^(-r/a) cosⁿθ, peak at 4a
const PN = 8 // lobe sharpness: the real 2p is n = 2; sharper so the dumbbells read
const TAU = Math.PI * 2

const dir = (r: Rng): Vec3 => {
  const z = r.RR(-1, 1), t = r.RR(0, TAU), q = Math.sqrt(1 - z * z)
  return [q * Math.cos(t), q * Math.sin(t), z]
}
const gauss = (r: Rng) => Math.sqrt(-2 * Math.log(Math.max(r.rnd(), 1e-9))) * Math.cos(TAU * r.rnd())
/** a Gamma(k, s) draw: the sum of k exponentials */
const gammaR = (r: Rng, k: number, s: number) => {
  let p = 1
  for (let i = 0; i < k; i++) p *= r.rnd()
  return -s * Math.log(Math.max(p, 1e-300))
}
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
/** two unit vectors at right angles to `axis` (and to each other) */
const perp = (axis: Vec3): [Vec3, Vec3] => {
  const b = cross(axis, axis[0] ? [0, 1, 0] : [1, 0, 0])
  const l = Math.hypot(...b)
  const bn: Vec3 = [b[0] / l, b[1] / l, b[2] / l]
  return [bn, cross(axis, bn)]
}
const axisOf = (id: OrbitalId) => ORBITALS.find((o) => o.id === id)!.axis!

const f2s = (r: number) => r * r * (2 - r / A2) ** 2 * Math.exp(-r / A2)
const F2MAX = Math.max(...Array.from({ length: 200 }, (_, i) => f2s(4 + i * 0.06))) * 1.02

/** A point in the orbital's probability cloud: dense where the electron is likely, thin toward the edges. */
export function sampleOrbital(id: OrbitalId, r: Rng): Vec3 {
  if (id === 's1') {
    let d: number
    do d = gammaR(r, 3, A1 / 2)
    while (d < 1.55 || d > 6)
    const u = dir(r)
    return [u[0] * d, u[1] * d, u[2] * d]
  }
  if (id === 's2') {
    let d: number
    do d = r.RR(4.6, 16)
    while (r.rnd() * F2MAX > f2s(d))
    const u = dir(r)
    return [u[0] * d, u[1] * d, u[2] * d]
  }
  const a = axisOf(id), [b, c] = perp(a)
  let d: number
  do d = gammaR(r, 12, AP / 3)
  while (d < 2.2 || d > 10)
  const ct = Math.pow(r.rnd(), 1 / (PN + 1)) * (r.rnd() < 0.5 ? -1 : 1), st = Math.sqrt(1 - ct * ct), ph = r.RR(0, TAU)
  const u = ct, v = st * Math.cos(ph), w = st * Math.sin(ph)
  return [0, 1, 2].map((k) => (a[k] * u + b[k] * v + c[k] * w) * d) as Vec3
}

// A 2p lobe's surface: a teardrop along the axis, from `y0` to `y1` out, `W` wide at its widest.
export const LOBE = { y0: 1.9, y1: 8.7, W: 1.8 }
const lobeNorm = Math.pow(0.54, 0.5) * Math.pow(0.46, 0.42)
const lobeW = (t: number) => (LOBE.W * Math.pow(t, 0.5) * Math.pow(1 - t, 0.42)) / lobeNorm

/** A point on the orbital's outline (a thin shell of dust around the sphere or lobe), which is what makes its shape readable. */
export function sampleShell(id: OrbitalId, r: Rng): Vec3 {
  if (id === 's1' || id === 's2') {
    const rad = (id === 's1' ? 2.6 : 9.7) + gauss(r) * (id === 's1' ? 0.16 : 0.28), u = dir(r)
    return [u[0] * rad, u[1] * rad, u[2] * rad]
  }
  const a = axisOf(id), [b, c] = perp(a)
  let t: number
  do t = r.rnd()
  while (r.rnd() > lobeW(t) / LOBE.W)
  const y = (LOBE.y0 + t * (LOBE.y1 - LOBE.y0)) * (r.rnd() < 0.5 ? -1 : 1), wd = lobeW(t) + gauss(r) * 0.12, ph = r.RR(0, TAU)
  return [0, 1, 2].map((k) => a[k] * y + (b[k] * Math.cos(ph) + c[k] * Math.sin(ph)) * wd) as Vec3
}

/** How much of an orbital's dust sits on its outline rather than in its volume. */
const SHELL_SHARE: Record<OrbitalId, number> = { s1: 0.85, s2: 0.9, px: 0.8, py: 0.8, pz: 0.8 }

/** One speck of the orbital's dust: mostly on the outline, the rest through the cloud. */
export const dustPoint = (id: OrbitalId, r: Rng): Vec3 => (r.rnd() < SHELL_SHARE[id] ? sampleShell(id, r) : sampleOrbital(id, r))

/** How many specks each orbital gets, as a share of the scene's dust budget: the p dumbbells are the biggest clouds. */
export const DUST_SHARE: Record<OrbitalId, number> = { s1: 0.6, s2: 0.75, px: 1.2, py: 1.2, pz: 1.2 }

export interface Nucleus {
  pos: Vec3[]
  /** 0 proton, 1 neutron, matching `pos` */
  kind: (0 | 1)[]
}

/**
 * A cluster of touching nucleons around the origin. The two kinds are spread out so both show from every side.
 * The same generator state gives the same nucleus, so give it its own generator to keep it steady across devices.
 */
export function packNucleus(r: Rng, protons: number, neutrons: number): Nucleus {
  const n = protons + neutrons
  const pos: Vec3[] = Array.from({ length: n }, () => {
    const u = dir(r), d = r.RR(0, 1.5 * Math.cbrt(n / 12))
    return [u[0] * d, u[1] * d, u[2] * d]
  })
  const min = NUCLEON_R * 1.86
  for (let it = 0; it < 300; it++) {
    for (const v of pos) {
      v[0] *= 0.97
      v[1] *= 0.97
      v[2] *= 0.97
    }
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++) {
          const a = pos[i], b = pos[j], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || 1e-4
          if (d < min) {
            const s = ((min - d) / d) * 0.5
            a[0] -= dx * s; a[1] -= dy * s; a[2] -= dz * s
            b[0] += dx * s; b[1] += dy * s; b[2] += dz * s
          }
        }
  }
  // interleave the kinds, then swap pairs to cut the number of same-kind neighbours
  let kind: (0 | 1)[] = []
  for (let p = protons, q = neutrons; p + q > 0; ) {
    if (p > 0 && (kind.length % 2 === 0 || q === 0)) (kind.push(0), p--)
    else (kind.push(1), q--)
  }
  const cost = (k: (0 | 1)[]) => {
    let c = 0
    for (let i = 0; i < n; i++)
      for (let j = i + 1; j < n; j++)
        if (k[i] === k[j] && Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1], pos[i][2] - pos[j][2]) < NUCLEON_R * 2.3) c++
    return c
  }
  let best = cost(kind)
  for (let it = 0; it < 400; it++) {
    const i = (r.rnd() * n) | 0, j = (r.rnd() * n) | 0
    if (kind[i] === kind[j]) continue
    const k = kind.slice()
    ;[k[i], k[j]] = [k[j], k[i]]
    const c = cost(k)
    if (c <= best) {
      best = c
      kind = k
    }
  }
  return { pos, kind }
}
