import { Orbit } from './orbit'
import { CARBON } from './sim/atom'

/** What the stage measures about itself, for scripted checks (`window.__m2.stats` with `?debug`). */
export interface Stats {
  /** the pixel ratio the renderer draws at */
  dpr: number
  /** phone-sized: fewer specks, bloom at half resolution, multisampling off */
  small: boolean
  /** meshes and point clouds the scene draws */
  objects: number
  /** draw calls of the last frame, post-processing passes included */
  calls: number
  /** the three.js shader programs that failed to compile (0 when all is well) */
  shaderErrors: number
}

/**
 * Matter 2, Into the atom, as one object: the atom's data, the orbiting camera and the clock. It runs from the render loop
 * (`update`, then the scene draws), so React never sees a frame. Session 1 only shows the atom; the forge rules, the
 * result and the reward arrive in the next sessions.
 */
export class Matter2Game {
  readonly atom = CARBON
  readonly orbit: Orbit
  readonly small: boolean
  readonly reduced: boolean
  /** real seconds since the screen opened */
  rclock = 0
  readonly stats: Stats = { dpr: 1, small: false, objects: 0, calls: 0, shaderErrors: 0 }

  constructor({ small, reduced }: { small: boolean; reduced: boolean }) {
    this.small = small
    this.reduced = reduced
    this.stats.small = small
    // a 3/4 view that turns by itself, slowly (one turn in about three minutes); not at all with reduced motion
    this.orbit = new Orbit({ azimuth: 0.62, elevation: 0.4, target: [0.6, 0.2, 0], autoSpeed: reduced ? 0 : 0.0335 })
  }

  /** First half of a frame, before the scene draws. */
  update(rdt: number) {
    this.rclock += rdt
    this.orbit.update(rdt)
  }

  dispose() {}
}
