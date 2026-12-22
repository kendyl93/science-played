import * as THREE from 'three'
import type { OrbitalId } from './sim/atom'

type RGB = [number, number, number]

/**
 * Matter 2, Into the atom: an amber cathedral. A dark warm haze of copper and amber with light falling through, a great
 * deal of empty void, and orbitals as probability dust. Mockup C's setting and dust with mockup B's colours per orbital:
 * gold for the s spheres, blue and violet for the p dumbbells. Values are linear RGB and HDR (above 1 they bloom).
 */
export const PALETTE = {
  fog: [0.03, 0.014, 0.004] as RGB,
  fogDensity: 0.012,
  sky: {
    top: [0.07, 0.035, 0.01] as RGB,
    mid: [0.03, 0.014, 0.004] as RGB,
    bottom: [0.008, 0.003, 0.001] as RGB,
    nebulaA: [0.06, 0.025, 0.005] as RGB,
    nebulaB: [0.04, 0.012, 0.004] as RGB,
    glow: [0.35, 0.18, 0.05] as RGB,
    glowDir: [0.2, 1, 0.1] as RGB,
  },
  /** the dust of each orbital: gold 1s and 2s, blue 2p along x, violet along y, blue-violet along z */
  orbital: {
    s1: [1.3, 0.85, 0.3],
    s2: [1.1, 0.7, 0.25],
    px: [0.2, 0.7, 1.5],
    py: [0.85, 0.3, 1.4],
    pz: [0.45, 0.4, 1.5],
  } as Record<OrbitalId, RGB>,
  proton: [0.12, 0.32, 1.25] as RGB,
  neutron: [1.1, 0.12, 0.08] as RGB,
  /** the "+" on a proton */
  plus: [2, 2, 1.9] as RGB,
  nucleusGlow: [1.5, 0.7, 0.2] as RGB,
  electron: [1.8, 1.5, 1] as RGB,
  motes: [1, 0.7, 0.35] as RGB,
  /** distant atoms: halo and ring colour, and the bright core */
  far: { halo: [0.6, 0.3, 0.07] as RGB, core: [1.4, 0.8, 0.35] as RGB },
  beams: { color: [0.22, 0.11, 0.03] as RGB, moteColor: [1.2, 0.8, 0.4] as RGB },
  /** the post chain: warm grade, strong vignette, a little more grain */
  post: { grade: [1.06, 0.98, 0.88] as RGB, vignette: 0.9, grain: 0.055, bloom: [0.55, 0.6, 0.75] as [number, number, number] },
}

/** The dust: how many specks, how big and how bright. A phone gets 45% of the specks, each a bit bigger and brighter. */
export const DUST = { n: 10000, size: [0.035, 0.065] as [number, number], alpha: [0.25, 0.6] as [number, number], phoneSize: 1.3, phoneAlpha: 1.5 }
/** the soft haze that gives each cloud volume */
export const HAZE = { n: 160, size: [1.2, 2.4] as [number, number], alpha: [0.01, 0.022] as [number, number] }
export const HAZE_SHARE: Record<OrbitalId, number> = { s1: 0.8, s2: 0.45, px: 1, py: 1, pz: 1 }

/**
 * How bright an orbital's dust is by how many electrons it holds (0, 1, 2): dim when empty, full when it is, so the
 * clouds visibly fill up. The s spheres are thin shells of dust and read faint next to the p lobes, so they get a boost.
 */
export const GAIN = { count: [0.62, 0.9, 1.2] as number[], boost: { s1: 1.9, s2: 2.6, px: 1, py: 1, pz: 1 } as Record<OrbitalId, number> }
/** free particles and effects */
export const FREE = {
  alpha: [1.5, 0.95, 0.35] as RGB,
  flash: [1.8, 1.7, 1.4] as RGB,
  hit: [1.6, 0.25, 0.15] as RGB,
  marker: [1.6, 1.3, 0.8] as RGB,
}

export const color = (c: RGB) => new THREE.Color().setRGB(c[0], c[1], c[2])

/** The neon glow of the finale: the red-orange of a neon sign (its strongest lines sit around 640 nm). HDR, so it blooms. */
export const NEON = {
  light: [2.5, 0.55, 0.1] as RGB,
  /** the dark red-orange the fog and the sky turn */
  fog: [0.07, 0.014, 0.004] as RGB,
  /** the hot centre of the exit */
  hot: [3, 2.2, 1.4] as RGB,
  /** the post chain at full glow: stronger bloom, a redder grade */
  post: { bloom: [1.15, 0.85, 0.55] as [number, number, number], grade: [1.22, 0.9, 0.78] as RGB },
}

/**
 * The zoom intro's three settings. Each is a sky gradient (bottom, middle, top, a glow in the top left corner) and the
 * fog colour: the moss and the drop in amber light, the water inside it, and the hydrogen atom, which is the amber of the atom itself.
 */
export const INTRO = {
  drop: {
    bottom: [0.004, 0.011, 0.003] as RGB,
    mid: [0.012, 0.034, 0.01] as RGB,
    top: [0.05, 0.07, 0.016] as RGB,
    glow: [0.95, 0.6, 0.16] as RGB,
    fog: [0.01, 0.026, 0.007] as RGB,
    fogDensity: 0.017,
  },
  water: {
    bottom: [0.002, 0.01, 0.018] as RGB,
    mid: [0.004, 0.034, 0.058] as RGB,
    top: [0.02, 0.085, 0.125] as RGB,
    glow: [0.2, 0.55, 0.62] as RGB,
    fog: [0.004, 0.026, 0.042] as RGB,
    fogDensity: 0.02,
  },
  atom: {
    bottom: PALETTE.sky.bottom,
    mid: PALETTE.sky.mid,
    top: PALETTE.sky.top,
    glow: PALETTE.sky.glow,
    fog: PALETTE.fog,
    fogDensity: 0.012,
  },
  /** what the point sprites (motes, bokeh) turn while Tardi is in the water */
  waterWash: [0.35, 1.1, 1.45] as RGB,
  /** oxygen red, hydrogen white, as every chemistry book draws them */
  oxygen: [1.45, 0.22, 0.16] as RGB,
  hydrogen: [1.15, 1.15, 1.3] as RGB,
  /** the cloud of electrons around a molecule */
  molHalo: [0.35, 0.85, 1.4] as RGB,
  moss: [[0.1, 0.4, 0.05], [0.26, 0.56, 0.08], [0.42, 0.5, 0.07], [0.06, 0.3, 0.07]] as RGB[],
}
