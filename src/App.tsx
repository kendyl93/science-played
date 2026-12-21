import { Navigate, Route, Routes } from 'react-router-dom'
import { Veil } from './components/Veil'
import { MapScreen } from './screens/MapScreen'
import { MissionScreen } from './screens/MissionScreen'
import { PlanetScreen } from './screens/PlanetScreen'

// Hash routes: #/ is the universe map, #/:chapter is a chapter's planet view, #/:chapter/:mission is a mission.
export function App() {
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
