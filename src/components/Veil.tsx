import { useEffect, useRef } from 'react'
import { veil } from '../lib/veil'

/** The veil element (see `lib/veil`). It never takes taps. */
export function Veil() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    veil.attach(ref.current)
    return () => veil.attach(null)
  }, [])
  return <div ref={ref} className="veil" aria-hidden="true" />
}
