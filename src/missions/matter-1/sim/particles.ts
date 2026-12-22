import { clamp } from '../../../look'
import { A, COL_X0, COL_X1, HT, N, R, W } from './level'
import { gasSpeed, updraftOn } from './heat'
import { hurt } from './player'
import type { Sim } from './state'

// spatial hash for atom-atom collisions
const HC = 0.8
const HCOLS = Math.ceil(W / HC)
const HROWS = Math.ceil(HT / HC)
const head = new Int32Array(HCOLS * HROWS)
const next = new Int32Array(N)

function collideTiles(s: Sim, i: number, e: number) {
  const { pos, vel } = s
  let x = pos[i * 2], y = pos[i * 2 + 1]
  if (x < R) {
    x = R
    vel[i * 2] = Math.abs(vel[i * 2]) * e
  } else if (x > W - R) {
    x = W - R
    vel[i * 2] = -Math.abs(vel[i * 2]) * e
  }
  if (y < R) {
    y = R
    vel[i * 2 + 1] = Math.abs(vel[i * 2 + 1]) * e
  } else if (y > HT - R) {
    y = HT - R
    vel[i * 2 + 1] = -Math.abs(vel[i * 2 + 1]) * e
  }
  const c0 = Math.floor((x - R) / A), c1 = Math.floor((x + R) / A), r0 = Math.floor((y - R) / A), r1 = Math.floor((y + R) / A)
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      if (!s.solidAt(c, r)) continue
      const bx = c * A, by = r * A, qx = clamp(x, bx, bx + A), qy = clamp(y, by, by + A)
      const dx = x - qx, dy = y - qy
      const d2 = dx * dx + dy * dy
      if (d2 >= R * R) continue
      if (d2 < 1e-10) {
        const l = x - bx, rt = bx + A - x, bt = y - by, tp = by + A - y, m = Math.min(l, rt, bt, tp)
        if (m === tp) {
          y = by + A + R
          vel[i * 2 + 1] = Math.max(0, vel[i * 2 + 1])
        } else if (m === bt) {
          y = by - R
          vel[i * 2 + 1] = Math.min(0, vel[i * 2 + 1])
        } else if (m === l) {
          x = bx - R
          vel[i * 2] = Math.min(0, vel[i * 2])
        } else {
          x = bx + A + R
          vel[i * 2] = Math.max(0, vel[i * 2])
        }
        continue
      }
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d
      x += nx * (R - d)
      y += ny * (R - d)
      const vn = vel[i * 2] * nx + vel[i * 2 + 1] * ny
      if (vn < 0) {
        vel[i * 2] -= (1 + e) * vn * nx
        vel[i * 2 + 1] -= (1 + e) * vn * ny
      }
    }
  pos[i * 2] = x
  pos[i * 2 + 1] = y
}

const hashOf = (x: number, y: number) => clamp(Math.floor(y / HC), 0, HROWS - 1) * HCOLS + clamp(Math.floor(x / HC), 0, HCOLS - 1)

/**
 * One physics step of the argon: liquid sloshes under gravity, gas flies at its thermal speed (and
 * rides the hot plate's column), atoms bounce off each other, the rock, ice and Tardi, and ions carry
 * their free electron. `collectBonds` records liquid pairs for the drawing.
 */
export function step(s: Sim, dt: number, collectBonds: boolean) {
  const { pos, vel, phase, ion, epos, evel, liqBonds } = s
  const gs = gasSpeed(s), up = updraftOn(s), damp = Math.exp(-0.6 * dt)
  for (let i = 0; i < N; i++) {
    const p = phase[i], ix = i * 2
    if (p === 1) {
      vel[ix + 1] -= 14 * dt
      vel[ix] += (Math.random() - 0.5) * 14 * dt
      vel[ix] *= damp
      vel[ix + 1] *= damp
    } else if (p === 2) {
      if (up) {
        const inCol = pos[ix] > COL_X0 && pos[ix] < COL_X1
        if (inCol) vel[ix + 1] += 14 * dt
        if (pos[ix + 1] > 15.5 && pos[ix] > COL_X0 - 2) vel[ix] += 7 * dt
      }
      let sp = Math.hypot(vel[ix], vel[ix + 1])
      if (sp < 1e-3) {
        const a = Math.random() * 6.283
        vel[ix] = Math.cos(a)
        vel[ix + 1] = Math.sin(a)
        sp = 1
      }
      const tgt = gs * (ion[i] ? 1.15 : 1), f = 1 + (tgt / sp - 1) * Math.min(1, 2 * dt)
      vel[ix] *= f
      vel[ix + 1] *= f
    }
  }
  head.fill(-1)
  for (let i = 0; i < N; i++)
    if (phase[i]) {
      const h = hashOf(pos[i * 2], pos[i * 2 + 1])
      next[i] = head[h]
      head[h] = i
    }
  if (collectBonds) liqBonds.length = 0
  const D = 2 * R, D2 = D * D
  for (let i = 0; i < N; i++) {
    const pi = phase[i]
    if (!pi) continue
    const ix = i * 2, hx = clamp(Math.floor(pos[ix] / HC), 0, HCOLS - 1), hy = clamp(Math.floor(pos[ix + 1] / HC), 0, HROWS - 1)
    for (let oy = -1; oy <= 1; oy++)
      for (let ox = -1; ox <= 1; ox++) {
        const gx = hx + ox, gy = hy + oy
        if (gx < 0 || gy < 0 || gx >= HCOLS || gy >= HROWS) continue
        for (let j = head[gy * HCOLS + gx]; j >= 0; j = next[j]) {
          if (j <= i) continue
          const pj = phase[j], jx = j * 2, dx = pos[jx] - pos[ix], dy = pos[jx + 1] - pos[ix + 1], d2 = dx * dx + dy * dy
          if (pi === 1 && pj === 1) {
            if (d2 < 1.0 && d2 > D2) {
              const f = (3 * dt) / Math.sqrt(d2)
              vel[ix] += dx * f
              vel[ix + 1] += dy * f
              vel[jx] -= dx * f
              vel[jx + 1] -= dy * f
            }
            if (collectBonds && d2 < 0.62 && liqBonds.length < 1200) liqBonds.push(i, j)
          }
          if (d2 >= D2 || d2 < 1e-10) continue
          const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ov = (D - d) * 0.5
          pos[ix] -= nx * ov
          pos[ix + 1] -= ny * ov
          pos[jx] += nx * ov
          pos[jx + 1] += ny * ov
          const rv = (vel[jx] - vel[ix]) * nx + (vel[jx + 1] - vel[ix + 1]) * ny
          if (rv < 0) {
            const im = (pi === 2 && pj === 2 ? 1 : 0.55) * rv
            vel[ix] += nx * im
            vel[ix + 1] += ny * im
            vel[jx] -= nx * im
            vel[jx + 1] -= ny * im
          }
        }
      }
  }
  const t = s.tardi, tr = t.curl ? 0.4 : 0.55
  s.tLiquidNear = 0
  for (let i = 0; i < N; i++) {
    const p = phase[i]
    if (!p) continue
    const ix = i * 2
    pos[ix] += vel[ix] * dt
    pos[ix + 1] += vel[ix + 1] * dt
    collideTiles(s, i, p === 2 ? 1 : 0.05)
    const dx = pos[ix] - t.x, dy = pos[ix + 1] - t.y, d2 = dx * dx + dy * dy
    if (p === 1 && d2 < 1.0) s.tLiquidNear++
    if (p === 2 && d2 < (tr + R) ** 2 && d2 > 1e-8) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d
      pos[ix] = t.x + nx * (tr + R)
      pos[ix + 1] = t.y + ny * (tr + R)
      const rv = (vel[ix] - t.vx) * nx + (vel[ix + 1] - t.vy) * ny
      if (rv < 0) {
        vel[ix] -= 2 * rv * nx
        vel[ix + 1] -= 2 * rv * ny
        const k = t.curl ? 0.04 : 0.16
        t.vx += rv * nx * k
        t.vy += rv * ny * k
        if (!t.curl && -rv > 5.5) hurt(s, 'atom', 'Ouch! A hot gas atom slammed into Tardi.', -nx, -ny, 0)
      }
    }
    if (ion[i]) {
      const es = gs * 2.5
      evel[ix] += (Math.random() - 0.5) * es * 10 * dt
      evel[ix + 1] += (Math.random() - 0.5) * es * 10 * dt
      const sp = Math.hypot(evel[ix], evel[ix + 1]) || 1
      evel[ix] *= es / sp
      evel[ix + 1] *= es / sp
      epos[ix] += evel[ix] * dt
      epos[ix + 1] += evel[ix + 1] * dt
      if (epos[ix] < 0.1 || epos[ix] > W - 0.1) {
        evel[ix] *= -1
        epos[ix] = clamp(epos[ix], 0.1, W - 0.1)
      }
      if (epos[ix + 1] < 0.1 || epos[ix + 1] > HT - 0.1) {
        evel[ix + 1] *= -1
        epos[ix + 1] = clamp(epos[ix + 1], 0.1, HT - 0.1)
      }
    }
  }
}
