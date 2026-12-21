import { A, COLS, DOOR, LEDGE_TOP, LEVER_DEFS, metal, N, ROWS, ci, type LeverDef, W } from './level'
import type { Host } from './host'
import { clamp } from '../../../look'

export interface Keys {
  left: number
  right: number
  up: number
  down: number
  /** edge: jump pressed this frame */
  jumpP: number
  /** edge: lever pressed this frame */
  useP: number
}

export interface TardiState {
  x: number
  y: number
  vx: number
  vy: number
  hw: number
  hh: number
  face: number
  ground: boolean
  curl: boolean
  inLiquid: boolean
  hitCd: number
  walk: number
  flash: number
}

export interface Lever extends LeverDef {
  on: boolean
  /** seconds left of the "switched off by the other side" blink */
  autoOff: number
  /** bumps each time the other side switches this one off, so the label can restart its animation */
  autoOffSeq: number
}

/** phase of an atom: 0 solid (locked in a cell), 1 liquid, 2 gas */
export type Phase = 0 | 1 | 2

export const START = { x: 2.15, y: LEDGE_TOP + 0.43 }

/**
 * The whole simulation state of Matter 1, in plain typed arrays: the argon (temperature, melt and boil
 * progress, 340 atoms), Tardi, the levers and the door. It never touches React or three.js; the
 * functions in this folder step it, and the scene and the overlays only read it.
 */
export class Sim {
  readonly host: Host

  // argon
  T = 60
  /** 0..1: how much of the crystal has melted */
  melt = 0
  /** 0..1: how much of the liquid has boiled */
  boil = 0
  doorOpen = false
  doorLift = 0
  hitsN = 0
  won = false
  t0 = 0
  /** look time in game seconds. It never resets: it is the page session's clock */
  clock = 0
  shockT = 0
  /** bumped on every respawn so the camera can snap */
  respawns = 0
  hintI = 0
  readonly seen: Record<string, boolean> = {}

  // atoms
  readonly ice = new Int16Array(COLS * ROWS)
  readonly pos = new Float32Array(N * 2)
  readonly vel = new Float32Array(N * 2)
  readonly cell = new Int16Array(N)
  readonly phase = new Uint8Array(N)
  readonly ion = new Uint8Array(N)
  readonly ionRank = new Uint16Array(N)
  /** the free electron of each ion */
  readonly epos = new Float32Array(N * 2)
  readonly evel = new Float32Array(N * 2)
  /** drawn colour of each atom, eased toward its state colour */
  readonly col = new Float32Array(N * 3)
  readonly zOff = new Float32Array(N)
  nSolid = 0
  nGas = 0
  /** liquid atom pairs close enough to draw a bond between, filled by the particle step */
  readonly liqBonds: number[] = []
  tLiquidNear = 0

  readonly tardi: TardiState = { x: 0, y: 0, vx: 0, vy: 0, hw: 0.55, hh: 0.42, face: 1, ground: false, curl: false, inLiquid: false, hitCd: 0, walk: 0, flash: 0 }
  readonly levers: Lever[] = LEVER_DEFS.map((d) => ({ ...d, on: false, autoOff: 0, autoOffSeq: 0 }))
  readonly L = Object.fromEntries(this.levers.map((l) => [l.id, l])) as Record<Lever['id'], Lever>
  readonly keys: Keys = { left: 0, right: 0, up: 0, down: 0, jumpP: 0, useP: 0 }

  constructor(host: Host) {
    this.host = host
    const idx = [...Array(N).keys()]
    for (let i = N - 1; i > 0; i--) {
      const j = (Math.random() * (i + 1)) | 0
      ;[idx[i], idx[j]] = [idx[j], idx[i]]
    }
    idx.forEach((a, r) => (this.ionRank[a] = r))
    for (let i = 0; i < N; i++) this.zOff[i] = (((i * 37) % 7) - 3) * 0.07
  }

  /** a new run: cold crystal wall, everything off, Tardi on the start ledge */
  reset() {
    this.T = 60
    this.melt = 0
    this.boil = 0
    this.doorOpen = false
    this.doorLift = 0
    this.hitsN = 0
    this.won = false
    this.t0 = performance.now()
    this.hintI = 0
    for (const k in this.seen) delete this.seen[k]
    this.levers.forEach((l) => (l.on = false))
    this.ice.fill(0)
    this.ion.fill(0)
    let k = 0
    for (let c = 7; c <= 26; c++)
      for (let r = 0; r <= 16; r++, k++) {
        const cc = ci(c, r)
        this.ice[cc] = k + 1
        this.cell[k] = cc
        this.phase[k] = 0
        this.pos[k * 2] = (c + 0.5) * A
        this.pos[k * 2 + 1] = (r + 0.5) * A
        this.vel[k * 2] = this.vel[k * 2 + 1] = 0
        this.col[k * 3] = 0.3
        this.col[k * 3 + 1] = 0.69
        this.col[k * 3 + 2] = 0.43
      }
    this.nSolid = N
    this.nGas = 0
  }

  respawn() {
    this.respawns++
    Object.assign(this.tardi, { x: START.x, y: START.y, vx: 0, vy: 0, curl: false, hw: 0.55, hh: 0.42 })
  }

  /** show a hint-style message only the first time `k` happens in this run */
  once(k: string, msg: string, ms?: number) {
    if (!this.seen[k]) {
      this.seen[k] = true
      this.host.toast(msg, ms)
    }
  }

  solidAt(c: number, r: number) {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return true
    const k = ci(c, r)
    return !!(metal[k] || this.ice[k] || (!this.doorOpen && c === DOOR.c && r >= DOOR.r0 && r <= DOOR.r1))
  }

  boxHits(x: number, y: number, hw: number, hh: number, iceOnly = false) {
    const c0 = Math.floor((x - hw) / A), c1 = Math.floor((x + hw - 1e-4) / A), r0 = Math.floor((y - hh) / A), r1 = Math.floor((y + hh - 1e-4) / A)
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= c1; c++) {
        if (iceOnly) {
          if (c >= 0 && c < COLS && r >= 0 && r < ROWS && this.ice[ci(c, r)]) return true
        } else if (this.solidAt(c, r)) return true
      }
    return false
  }

  nearLever() {
    const t = this.tardi
    let best: Lever | null = null, bd = 1e9
    for (const l of this.levers) {
      const d = Math.hypot(l.x - t.x, l.y + 0.4 - t.y)
      if (d < (l.reach || 1.4) && d < bd) {
        bd = d
        best = l
      }
    }
    return best
  }

  /** where the camera should centre when Tardi respawns: clamped so the view stays in the room */
  static camXFor(x: number, follow: boolean, viewW: number) {
    return follow ? clamp(x, viewW / 2 - 0.5, W - viewW / 2 + 0.5) : W / 2
  }
}
