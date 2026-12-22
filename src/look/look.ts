import * as THREE from 'three'
import { fogU } from './glsl'
import { pointsMat } from './points'
import { createRockMat, type RockMatOptions } from './rock'
import { lin, makeRng, type Rng } from './util'

export interface LookUniforms {
  /** seconds of look time (animates caustics, motes, glows) */
  uTime: { value: number }
  /** the mood colour of the moment; a mission eases it toward the state it is in */
  uTint: { value: THREE.Color }
  /** pixels per world unit at distance 1, so points scale with the screen */
  uScale: { value: number }
  /** a wash over every point sprite: 0 leaves them alone, 1 repaints them in `uWashCol` at their own brightness (Matter 2's neon glow) */
  uWash: { value: number }
  uWashCol: { value: THREE.Color }
}

export interface LookOptions {
  /** phones: fewer motes, lower detail, cheaper bloom */
  small: boolean
  /** prefers-reduced-motion */
  reduced: boolean
  /** starting mood colour (linear RGB, HDR) */
  tint?: THREE.Color
}

/**
 * The shared look: one object per mission screen. It owns the uniforms every look shader reads
 * (time, tint, point scale) and the seeded random source, and hands out materials bound to them.
 * Builders in this folder take a `Look` first; a mission passes its own palette and layout.
 */
export class Look implements Rng {
  readonly small: boolean
  readonly reduced: boolean
  readonly u: LookUniforms
  readonly rnd: () => number
  readonly RR: (a: number, b: number) => number

  constructor({ small, reduced, tint }: LookOptions) {
    this.small = small
    this.reduced = reduced
    this.u = { uTime: { value: 0 }, uTint: { value: tint ?? lin(0.16, 1.5, 0.42) }, uScale: { value: 1 }, uWash: { value: 0 }, uWashCol: { value: lin(1, 1, 1) } }
    const r = makeRng()
    this.rnd = r.rnd
    this.RR = r.RR
  }

  rockMat(opts?: RockMatOptions) {
    return createRockMat(this.u, opts)
  }

  /**
   * Additive point sprites. shape: 0 halo, 1 bokeh disc, 2 hot core, 3 soft grain, 4 a disc with a minus (Matter 2's electron).
   * mode: 0 static, 1 rising dust, 2 drifting bokeh, 3 shimmering orbital dust, 4 motes in a wide volume, 5 distant drifting layer.
   * Modes 3 to 5 keep every point at least a pixel and a half wide.
   */
  pointsMat(shape: 0 | 1 | 2 | 3 | 4, mode: 0 | 1 | 2 | 3 | 4 | 5 = 0) {
    return pointsMat(this.u, shape, mode)
  }

  /** Shared uniforms for a custom ShaderMaterial of the look: time, tint, fog. */
  uniforms<T extends Record<string, THREE.IUniform>>(extra?: T) {
    return { uTime: this.u.uTime, uTint: this.u.uTint, ...fogU(), ...extra }
  }
}
