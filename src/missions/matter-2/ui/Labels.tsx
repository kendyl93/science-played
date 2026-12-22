import { useEffect, useRef } from 'react'
import { useStore } from '../../../lib/store'
import type { Matter2Game } from '../game'
import type { OrbitalId, Vec3 } from '../sim/atom'
import { ORBITAL_LABEL } from '../sim/elements'

/** where each orbital's label hangs: on its sphere or at the end of its lobe */
const ANCHORS: Record<OrbitalId | 'nucleus', Vec3> = {
  nucleus: [0, -2.7, 0],
  s1: [0, 2.9, 0],
  s2: [6.9, 6.9, 0],
  px: [9.1, 0, 0],
  py: [0, 9.1, 0],
  pz: [0, 0, 9.1],
}
const IDS = [...(Object.keys(ANCHORS) as (OrbitalId | 'nucleus')[]), 'exit'] as const

/** Orbital names with their electrons (●○), so the player can aim at them and see which are full. Written straight to the DOM each frame. */
export function Labels({ game }: { game: Matter2Game }) {
  const els = useRef<Partial<Record<string, HTMLDivElement | null>>>({})
  const h = useStore(game.hud)
  useEffect(() => {
    return game.onFrame(() => {
      for (const id of IDS) {
        const el = els.current[id]
        if (!el) continue
        const where = id === 'exit' ? game.finale.exit : ANCHORS[id]
        const q = where && (id !== 'exit' || (game.finale.open > 0.5 && game.finale.state !== 'through' && game.finale.state !== 'done')) ? game.project(where) : null
        if (!q) el.style.display = 'none'
        else {
          // a label at the screen's edge stays whole, so a phone shows every orbital's name
          const half = el.offsetWidth / 2 + 6, x = Math.min(innerWidth - half, Math.max(half, q[0]))
          el.style.display = ''
          el.style.transform = `translate(${x.toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`
        }
      }
    })
  }, [game])
  const dots = (n: number) => '●'.repeat(n) + '○'.repeat(2 - n)
  return (
    <div className="labels" aria-hidden="true">
      <div className="lbl nuc" ref={(e) => void (els.current.nucleus = e)}>nucleus</div>
      {(['s1', 's2', 'px', 'py', 'pz'] as OrbitalId[]).map((id) => (
        <div key={id} className={'lbl orb' + (h.orbitals[id] >= 2 ? ' full' : h.orbitals[id] ? ' some' : '')} ref={(e) => void (els.current[id] = e)}>
          {ORBITAL_LABEL[id]} <span>{dots(h.orbitals[id])}</span>
        </div>
      ))}
      <div className="lbl exit" ref={(e) => void (els.current.exit = e)}>exit</div>
    </div>
  )
}
