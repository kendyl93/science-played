import * as THREE from 'three'

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

export const sstep = (a: number, b: number, v: number) => {
  const k = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return k * k * (3 - 2 * k)
}

/** A colour from linear RGB. Values above 1 are fine: they are HDR and make the bloom pass glow. */
export const lin = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b)

export interface Rng {
  /** 0..1 */
  rnd(): number
  /** a..b */
  RR(a: number, b: number): number
}

/**
 * The seeded generator behind every scatter (motes, crystals, cells). The same seed
 * and the same call order give the same scene, so builders must run in a fixed order.
 */
export function makeRng(seed = 7): Rng {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  return { rnd, RR: (a, b) => a + (b - a) * rnd() }
}

/** Free the GPU buffers of everything under `root` (geometry and materials). */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (m.geometry) m.geometry.dispose()
    const mat = m.material as THREE.Material | THREE.Material[] | undefined
    if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
    else mat?.dispose()
    if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose()
  })
}
