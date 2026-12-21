import { memo, useEffect, useRef } from 'react'
import type { Matter1Game } from '../game'
import { createLabels, type LabelEls } from '../labels'
import { LEVER_DEFS } from '../sim/level'

/**
 * The pills that float next to things in the world: levers, the exit, Tardi, and one example of each
 * state. React renders them once; `createLabels` moves them every frame.
 */
export const Labels = memo(function Labels({ game, root }: { game: Matter1Game; root: React.RefObject<HTMLElement | null> }) {
  const els = useRef<LabelEls>({ levers: { burner: null, freezer: null, plate: null, master: null }, exit: null, tardi: null, solid: null, liquid: null, gas: null, ion: null, e: null })
  useEffect(() => {
    if (!root.current) return
    return game.onFrame(createLabels(game, els.current, root.current))
  }, [game, root])
  const hidden = { display: 'none' } as const
  const set = (k: Exclude<keyof LabelEls, 'levers'>) => (el: HTMLDivElement | null) => void (els.current[k] = el)
  return (
    <div className="labels">
      {LEVER_DEFS.map((l) => (
        <div key={l.id} className="lbl" style={hidden} ref={(el) => void (els.current.levers[l.id] = el)}>{l.name}</div>
      ))}
      <div className="lbl" style={hidden} ref={set('exit')}>Exit: needs electric current</div>
      <div className="lbl" style={hidden} ref={set('tardi')}>Tardi</div>
      <div className="lbl ph" style={hidden} ref={set('solid')}>Solid argon: atoms locked by bonds</div>
      <div className="lbl ph" style={hidden} ref={set('liquid')}>Liquid argon: weak bonds, flows</div>
      <div className="lbl ph" style={hidden} ref={set('gas')}>Argon gas: no bonds</div>
      <div className="lbl ph" style={hidden} ref={set('ion')}>Ion: atom that lost an electron</div>
      <div className="lbl ph" style={hidden} ref={set('e')}>Free electron</div>
    </div>
  )
})
