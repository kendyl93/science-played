import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { sound } from './lib/audio'
import { Veil } from './components/Veil'
import { MapScreen } from './screens/MapScreen'
import { MissionScreen } from './screens/MissionScreen'
import { PlanetScreen } from './screens/PlanetScreen'

// Hash routes: #/ is the universe map, #/:chapter is a chapter's planet view, #/:chapter/:mission is a mission.
export function App() {
  // The audio starts inside the first tap or key press (iOS and every other browser only allow it there), from any screen.
  // The capture phase runs this before the screen's own handler, so that handler's sound is already queued for it.
  useEffect(() => {
    const events = ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const
    const wake = () => {
      sound.init()
      if (sound.running) events.forEach((e) => removeEventListener(e, wake, true))
    }
    events.forEach((e) => addEventListener(e, wake, true))
    // ?debug exposes the kit for scripted checks: window.__sound.cues, .heard(), .music.current
    if (new URLSearchParams(location.search).has('debug')) (window as unknown as { __sound?: typeof sound }).__sound = sound
    return () => events.forEach((e) => removeEventListener(e, wake, true))
  }, [])
  return (
    <>
      <Routes>
        <Route path="/" element={<MapScreen />} />
        <Route path="/:chapter" element={<PlanetScreen />} />
        <Route path="/:chapter/:mission" element={<MissionScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Veil />
    </>
  )
}
