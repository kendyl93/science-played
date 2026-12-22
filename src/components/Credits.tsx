import { useRef } from 'react'
import { CREDITS_URL, EFFECT_CREDITS, MUSIC_CREDITS } from '../lib/credits'
import './credits.css'

/** A small "Credits" button that opens the music credits (CC BY asks for them) and the sources of the sound effects. */
export function Credits({ className }: { className?: string }) {
  const dlg = useRef<HTMLDialogElement>(null)
  return (
    <>
      <button className={className} onClick={() => dlg.current?.showModal()}>Credits</button>
      <dialog className="credits" ref={dlg} onClick={(e) => e.target === dlg.current && dlg.current.close()}>
        <h2>Credits</h2>
        <h3>Music</h3>
        {MUSIC_CREDITS.map((l) => (
          <p key={l}>{l}</p>
        ))}
        <h3>Sound effects</h3>
        {EFFECT_CREDITS.map((l) => (
          <p key={l}>{l}</p>
        ))}
        <p>
          <a href={CREDITS_URL} target="_blank" rel="noreferrer">Every file and where it came from</a>
        </p>
        <button className="close" autoFocus onClick={() => dlg.current?.close()}>Close</button>
      </dialog>
    </>
  )
}
