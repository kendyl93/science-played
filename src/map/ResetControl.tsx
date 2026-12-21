import { useState } from 'react'
import { save } from '../lib/save'

/** A small corner control: "Reset progress", then an inline confirm before anything is erased. */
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
        <button onClick={() => setConfirming(true)}>Reset progress</button>
      )}
    </div>
  )
}
