import { A, COLS, DOOR, N, ROWS, ci, metal } from './level'
import { gasSpeed } from './heat'
import type { Sim } from './state'

function pick(s: Sim, want: number, score: (i: number) => number) {
  let b = -1, bs = -Infinity
  for (let i = 0; i < N; i++)
    if (s.phase[i] === want) {
      const sc = score(i)
      if (sc > bs) {
        bs = sc
        b = i
      }
    }
  return b
}

/** the free cell nearest the floor under x where a freezing atom can lock in (it must sit on something) */
function freeCell(s: Sim, x: number) {
  const c0 = Math.floor(x / A)
  let best = -1, bd = 1e9
  for (let r = 0; r < ROWS - 1; r++)
    for (let c = 0; c < COLS; c++) {
      const dc = c - c0
      const k = ci(c, r)
      if (metal[k] || s.ice[k] || (c === DOOR.c && r >= DOOR.r0 && r <= DOOR.r1)) continue
      if (!(r === 0 || metal[ci(c, r - 1)] || s.ice[ci(c, r - 1)])) continue
      const d = r * 3 + Math.abs(dc) * 0.08
      if (d < bd) {
        bd = d
        best = k
      }
    }
  return best
}

/** Move atoms between solid, liquid and gas so the counts follow melt and boil progress. */
export function syncPhases(s: Sim) {
  const wantSolid = s.boil > 0 ? 0 : Math.round((1 - s.melt) * N), wantGas = Math.round(s.boil * N)
  let guard = 40
  while (s.nSolid > wantSolid && guard--) {
    const i = pick(s, 0, (i) => s.pos[i * 2 + 1] + Math.random() * 0.4)
    s.ice[s.cell[i]] = 0
    s.cell[i] = -1
    s.phase[i] = 1
    s.vel[i * 2] = (Math.random() - 0.5) * 1.5
    s.vel[i * 2 + 1] = 0
    s.nSolid--
  }
  while (s.nSolid < wantSolid && guard--) {
    const i = pick(s, 1, (i) => -s.pos[i * 2 + 1])
    if (i < 0) break
    const k = freeCell(s, s.pos[i * 2])
    if (k < 0) break
    s.ice[k] = i + 1
    s.cell[i] = k
    s.phase[i] = 0
    s.nSolid++
  }
  while (s.nGas < wantGas && guard--) {
    const i = pick(s, 1, (i) => s.pos[i * 2 + 1] + Math.random() * 0.3)
    if (i < 0) break
    s.phase[i] = 2
    s.vel[i * 2 + 1] += 4
    s.vel[i * 2] += (Math.random() - 0.5) * 4
    s.nGas++
  }
  while (s.nGas > wantGas && guard--) {
    const i = pick(s, 2, (i) => -s.pos[i * 2 + 1] + Math.random())
    if (i < 0) break
    s.phase[i] = 1
    s.ion[i] = 0
    s.nGas--
  }
}

/** Ionize the first round(x·N) gas atoms in a fixed random order; each new ion gets a free electron. */
export function syncIons(s: Sim, x: number) {
  const ic = Math.round(x * N), es = gasSpeed(s) * 2.5
  for (let i = 0; i < N; i++) {
    const on = s.phase[i] === 2 && s.ionRank[i] < ic ? 1 : 0
    if (on && !s.ion[i]) {
      s.epos[i * 2] = s.pos[i * 2]
      s.epos[i * 2 + 1] = s.pos[i * 2 + 1]
      const a = Math.random() * 6.283
      s.evel[i * 2] = Math.cos(a) * es
      s.evel[i * 2 + 1] = Math.sin(a) * es
    }
    s.ion[i] = on
  }
}
