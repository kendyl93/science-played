import { Navigate, Route, Routes } from 'react-router-dom'
import { MapScreen } from './screens/MapScreen'
import { MissionScreen } from './screens/MissionScreen'

// Hash routes: #/ is the map, #/:chapter/:mission is a mission.
export function App() {
  return (
    <Routes>
      <Route path="/" element={<MapScreen />} />
      <Route path="/:chapter/:mission" element={<MissionScreen />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
