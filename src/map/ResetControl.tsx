import { useState } from 'react'
import { Credits } from '../components/Credits'
import { SoundToggle } from '../components/SoundToggle'
import { save } from '../lib/save'

/** The map's corner controls: the sound toggle, Credits, and "Reset progress" (with an inline confirm before anything is erased). */
export function ResetControl() {
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="reset" role="group" aria-label="Progress">
      {confirming ? (
        <>
          <span>Erase all stars and unlocks?</span>
          <button className="danger" autoFocus onClick={() => { save.resetProgress(); setConfirming(false) }}>Yes, reset</button>
          <button onClick={() => setConfirming(false)}>Keep</button>
        </>
      ) : (
        <>
          <SoundToggle className="soundtoggle" />
          <Credits />
          <button onClick={() => setConfirming(true)}>Reset progress</button>
        </>
      )}
    </div>
  )
}
