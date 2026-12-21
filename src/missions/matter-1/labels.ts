import type { Matter1Game } from './game'
import { DOOR, A, EXIT_TOP, N, W, type LeverId } from './sim/level'

/** The DOM elements of the in-world labels; the Labels component fills them in. */
export interface LabelEls {
  levers: Record<LeverId, HTMLElement | null>
  exit: HTMLElement | null
  tardi: HTMLElement | null
  solid: HTMLElement | null
  liquid: HTMLElement | null
  gas: HTMLElement | null
  ion: HTMLElement | null
  e: HTMLElement | null
}

const DOOR_Y = ((DOOR.r0 + DOOR.r1 + 1) / 2) * A
// the Exit label points at the portal; if the readout card covers that spot, it moves down beside the door
const EXIT_SPOTS: [number, number, boolean?][] = [[28.6, EXIT_TOP + 2.6], [29.3, DOOR_Y + 1.2], [28.6, 12.55, true]] // last: under the exit shelf, pointing up

/**
 * Keeps the labels on the world points they name. Positions change every frame, so this writes styles
 * straight to the elements rather than through React state.
 */
export function createLabels(game: Matter1Game, els: LabelEls, root: HTMLElement) {
  const s = game.sim
  const seenSeq: Partial<Record<LeverId, number>> = {}
  let exitSpot = 0, exitT = 0, gasPick = 0, ionPick = -1, pickT = 0
  let anchS: [number, number] | null = null, anchL: [number, number] | null = null

  function place(el: HTMLElement, x: number, y: number, show = true, under = false) {
    if (!show) {
      el.style.display = 'none'
      return
    }
    const [sx, sy] = game.project(x, y)
    el.style.display = sx < -80 || sx > innerWidth + 80 ? 'none' : ''
    el.style.transform = under ? `translate(${sx}px,${sy}px) translate(-50%,8px)` : `translate(${sx}px,${sy}px) translate(-50%,-100%) translateY(-8px)`
  }

  function placeExitAt(i: number) {
    const el = els.exit!
    const [x, y, under] = EXIT_SPOTS[i]
    el.classList.toggle('under', !!under)
    place(el, x, y, true, under)
  }
  function placeExit() {
    const el = els.exit!
    if (s.doorOpen) {
      el.style.display = 'none'
      return
    }
    if (exitT > 1) {
      exitT--
      return placeExitAt(exitSpot)
    }
    exitT = 15
    const readCard = root.querySelector('.read')
    const blockers = [readCard, ...Object.values(els.levers)]
      .filter((e): e is Element => !!e && (e as HTMLElement).style.display !== 'none')
      .map((e) => e.getBoundingClientRect())
    const clear = (b: DOMRect) => blockers.every((r) => b.left > r.right + 4 || b.right < r.left - 4 || b.top > r.bottom + 2 || b.bottom < r.top - 2)
    for (exitSpot = 0; exitSpot < EXIT_SPOTS.length - 1; exitSpot++) {
      placeExitAt(exitSpot)
      if (clear(el.getBoundingClientRect())) return
    }
    placeExitAt(exitSpot)
  }

  return function labels(_rdt: number, dt: number) {
    const { pos, phase, ion, epos, tardi } = s
    const near = s.nearLever()
    for (const l of s.levers) {
      const el = els.levers[l.id]
      if (!el) continue
      el.classList.toggle('near', l === near)
      if (seenSeq[l.id] !== l.autoOffSeq) {
        // the other side just switched this one off: restart the blink
        seenSeq[l.id] = l.autoOffSeq
        if (l.autoOffSeq > 0) {
          el.classList.remove('autooff')
          void el.offsetWidth
          el.classList.add('autooff')
        }
      }
      if (!(l.autoOff > 0) && el.classList.contains('autooff')) el.classList.remove('autooff')
      const html = `${l.name} · ${l.on ? '<b>ON</b>' : l.autoOff > 0 ? '<b>switched off</b>' : 'off'}${l === near ? (game.touch ? ' · tap Use' : ' · press E') : ''}`
      if (el.innerHTML !== html) el.innerHTML = html
      place(el, l.wall ? W - 0.6 : l.x, l.y + (l.wall ? 0.6 : l.lo || 1.1))
    }
    placeExit()
    place(els.tardi!, tardi.x, tardi.y + 2.5, s.clock < 6)
    pickT -= dt
    if (pickT <= 0) {
      pickT = 0.4
      let sx = 0, sy = 0, sn = 0, lx = 0, ly = 0, ln = 0
      for (let i = 0; i < N; i++) {
        if (phase[i] === 0) {
          sx += pos[i * 2]
          sy = Math.max(sy, pos[i * 2 + 1])
          sn++
        } else if (phase[i] === 1) {
          lx += pos[i * 2]
          ly = Math.max(ly, pos[i * 2 + 1])
          ln++
        }
      }
      anchS = sn > 12 ? [sx / sn, sy + 0.5] : null
      anchL = ln > 12 ? [lx / ln, ly + 0.5] : null
      if (phase[gasPick] !== 2 || Math.random() < 0.05) {
        gasPick = -1
        for (let i = 0; i < N; i++)
          if (phase[i] === 2 && !ion[i]) {
            gasPick = i
            if (Math.random() < 0.1) break
          }
      }
      if (ionPick < 0 || !ion[ionPick]) {
        ionPick = -1
        for (let i = 0; i < N; i++)
          if (ion[i]) {
            ionPick = i
            break
          }
      }
    }
    place(els.solid!, ...(anchS || [0, 0]), !!anchS)
    place(els.liquid!, ...(anchL || [0, 0]), !!anchL)
    place(els.gas!, pos[gasPick * 2] || 0, (pos[gasPick * 2 + 1] || 0) + 0.4, gasPick >= 0 && s.nGas > 12 && phase[gasPick] === 2 && !ion[gasPick])
    place(els.ion!, pos[ionPick * 2] || 0, (pos[ionPick * 2 + 1] || 0) + 0.4, ionPick >= 0)
    place(els.e!, epos[ionPick * 2] || 0, (epos[ionPick * 2 + 1] || 0) + 0.2, ionPick >= 0)
  }
}
