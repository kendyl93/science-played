import { clamp } from '../../../look'
import { ionFrac } from './argon'
import { A, COL_X0, COL_X1, DOOR, EXIT_TOP, LADDER } from './level'
import { updraftOn } from './heat'
import type { HitKind } from './host'
import type { Lever, Sim } from './state'

/** ★★★ for 0–2 hits, ★★ for up to 10, ★ for finishing */
export const starsFor = (hits: number) => (hits <= 2 ? 3 : hits <= 10 ? 2 : 1)

/** Tardi takes a hit: knockback only, no game over. A short cooldown stops hits from stacking. */
export function hurt(s: Sim, kind: HitKind, msg: string, nx: number, ny: number, power: number) {
  const t = s.tardi
  if (t.hitCd > 0 || s.won) return
  s.hitsN++
  t.hitCd = 0.9
  t.flash = 0.35
  t.vx += nx * power
  t.vy += ny * power
  s.host.emit({ type: 'hit', kind })
  s.host.toast(msg, 2500)
}

function moveTardi(s: Sim, dt: number) {
  const t = s.tardi
  const dx = t.vx * dt
  let n = Math.max(1, Math.ceil(Math.abs(dx) / 0.08)), st = dx / n
  for (let k = 0; k < n; k++) {
    if (!s.boxHits(t.x + st, t.y, t.hw, t.hh)) t.x += st
    else if (t.ground && !t.curl && !s.boxHits(t.x + st, t.y + 0.72, t.hw, t.hh)) {
      // step up onto a ledge one tile high
      t.y += 0.72
      t.x += st
    } else {
      t.vx = 0
      break
    }
  }
  const dy = t.vy * dt
  n = Math.max(1, Math.ceil(Math.abs(dy) / 0.08))
  st = dy / n
  for (let k = 0; k < n; k++) {
    if (!s.boxHits(t.x, t.y + st, t.hw, t.hh)) t.y += st
    else {
      t.vy = 0
      break
    }
  }
  t.ground = s.boxHits(t.x, t.y - 0.04, t.hw * 0.9, t.hh)
}

/** Walk, jump, swim, climb, curl into a tun, ride the column; trapped-in-ice and plasma shocks; reaching the door. */
export function updateTardi(s: Sim, dt: number) {
  const t = s.tardi, keys = s.keys
  t.hitCd = Math.max(0, t.hitCd - dt)
  t.flash = Math.max(0, t.flash - dt)
  if (keys.down && !t.curl) {
    t.curl = true
    t.hw = t.hh = 0.38
    s.host.emit({ type: 'curl', on: true })
  }
  if (!keys.down && t.curl && !s.boxHits(t.x, t.y + 0.05, 0.55, 0.42)) {
    t.curl = false
    t.hw = 0.55
    t.hh = 0.42
    t.y += 0.05
    s.host.emit({ type: 'curl', on: false })
  }
  t.inLiquid = s.tLiquidNear >= 3
  const up = updraftOn(s)
  const inCol = up && t.x > COL_X0 && t.x < COL_X1, top = up && t.y > 15.2 && t.x > COL_X0
  let g = -22
  const move = s.won ? 0 : (keys.right ? 1 : 0) - (keys.left ? 1 : 0)
  if (t.curl) {
    t.vx *= Math.exp(-(t.ground ? 6 : 0.8) * dt)
    if (inCol) {
      t.vy += (t.y < 16.4 ? 34 : 22) * dt
      if (t.y < 14.2) t.vx += ((COL_X0 + COL_X1) / 2 - t.x) * 2 * dt
    }
    if (top) t.vx += 5 * dt
    if (t.inLiquid) {
      g = -5
      t.vy *= Math.exp(-3 * dt)
      t.vx *= Math.exp(-3 * dt)
    }
  } else {
    if (move) t.face = move
    const onLadder = t.x > LADDER.x0 - 0.3 && t.x < LADDER.x1 + 0.3 && t.y < LADDER.top + 0.4 && keys.up && !t.inLiquid
    if (t.inLiquid) {
      t.vx += (move * 1.8 - t.vx) * Math.min(1, 6 * dt)
      g = -4
      if (keys.up) t.vy += 13 * dt
      t.vy *= Math.exp(-3 * dt)
      t.vx *= Math.exp(-1 * dt)
      if (keys.jumpP && t.vy > -1 && s.tLiquidNear < 6) t.vy = 7.2
    } else if (onLadder) {
      t.vx += (move * 2 - t.vx) * Math.min(1, 8 * dt)
      t.vy = 3
      g = 0
    } else {
      t.vx += (move * 4.2 - t.vx) * Math.min(1, (t.ground ? 14 : 5) * dt)
      if (keys.jumpP && t.ground) {
        t.vy = 8.6
        s.host.emit({ type: 'jump' })
      }
      if (inCol) t.vy += 12 * dt
    }
    if (Math.abs(t.vx) > 0.2) t.walk += dt * Math.abs(t.vx) * (t.inLiquid ? 1.5 : 2.5)
  }
  t.vy = clamp(t.vy + g * dt, -14, 9)
  moveTardi(s, dt)
  if (s.boxHits(t.x, t.y, t.hw * 0.7, t.hh * 0.7, true)) {
    hurt(s, 'trapped', 'Trapped! Tardi was inside the liquid when it froze. Back to the start ledge.', 0, 0, 0)
    t.hitCd = 0
    s.respawn()
    s.once('trapTip', '')
  }
  if (keys.useP) useLever(s)
  // plasma shocks
  const x = s.boil >= 1 ? ionFrac(s.T) : 0
  if (!t.curl && x > 0.02 && Math.random() < dt * 2.2 * x) {
    s.shockT = 0.15
    const a = Math.random() * 6.283
    hurt(s, 'shock', 'Zap! Charged plasma gave Tardi an electric shock. Curl up!', Math.cos(a), Math.abs(Math.sin(a)), 5)
  }
  if (s.doorOpen && !s.won && t.x + t.hw > DOOR.c * A - 0.1 && t.y > EXIT_TOP) win(s)
}

// heating and cooling never run together: switching one side on switches the other side off, visibly
const heats = (l: Lever) => l.kind === 'heat'
const cools = (l: Lever) => l.kind === 'cool' || l.kind === 'master'

function useLever(s: Sim) {
  const t = s.tardi, l = s.nearLever()
  if (!l || t.curl || !t.ground || s.won) return
  setLever(s, l, !l.on)
}

function setLever(s: Sim, l: Lever, on: boolean) {
  l.on = on
  s.host.emit({ type: 'lever', kind: l.kind, on })
  if (!on) return
  const off = s.levers.filter((o) => o.on && (heats(l) ? cools(o) : heats(o)))
  off.forEach((o, k) => {
    o.on = false
    o.autoOff = 1.4
    o.autoOffSeq++
    s.host.emit({ type: 'autoOff', delay: 0.07 + k * 0.12 })
  })
  if (off.length) s.host.toast(`${off.map((o) => o.name).join(' and ')} switched off: heating and cooling can't run at the same time.`, 3500)
}

function win(s: Sim) {
  s.won = true
  s.host.emit({ type: 'win' })
  s.host.win({ hits: s.hitsN, stars: starsFor(s.hitsN), secs: Math.round((performance.now() - s.t0) / 1000) })
}
