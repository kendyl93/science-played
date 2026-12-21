// The room: a side-view grid of 0.7-unit tiles. Everything the physics and the scene share about the level lives here.
export const A = 0.7
export const COLS = 43
export const ROWS = 26
export const W = COLS * A
export const HT = ROWS * A
/** atom radius */
export const R = 0.33
/** number of argon atoms */
export const N = 340

export const ci = (c: number, r: number) => r * COLS + c

export const LEDGE_TOP = 7.0
export const EXIT_TOP = 14.0
export const DOOR = { c: 42, r0: 20, r1: 22 }
/** convection column above the hot plate */
export const COL_X0 = 29 * A
export const COL_X1 = 35 * A
export const LADDER = { x0: 4.2, x1: 4.9, top: LEDGE_TOP + 0.3 }

/** 1 where the rock is (start ledge, exit ledge) */
export const metal = (() => {
  const m = new Uint8Array(COLS * ROWS)
  const fill = (c0: number, r0: number, c1: number, r1: number) => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) m[ci(c, r)] = 1
  }
  fill(0, 0, 5, 9) // start ledge, top y = 7.0
  fill(35, 19, 42, 19) // exit ledge, top y = 14.0
  return m
})()

export type LeverId = 'burner' | 'freezer' | 'plate' | 'master'
export interface LeverDef {
  id: LeverId
  name: string
  kind: 'heat' | 'cool' | 'master'
  x: number
  y: number
  /** label height above the lever, when it is not the default */
  lo?: number
  /** on the right wall */
  wall?: boolean
  /** how close Tardi must be to pull it */
  reach?: number
}
export const LEVER_DEFS: LeverDef[] = [
  { id: 'burner', name: 'Burner', kind: 'heat', x: 0.85, y: LEDGE_TOP },
  { id: 'freezer', name: 'Freezer', kind: 'cool', x: 3.45, y: LEDGE_TOP, lo: 1.8 },
  { id: 'plate', name: 'Hot plate', kind: 'heat', x: 29.7, y: 7.4, wall: true, reach: 1.8 },
  { id: 'master', name: 'Master freezer', kind: 'master', x: 25.6, y: EXIT_TOP },
]
