import { Link, useParams } from 'react-router-dom'
import { Matter1 } from '../missions/matter-1'

// Missions are screens of the one app, routed by hash: #/matter/1 is Matter, mission 1.
export function MissionScreen() {
  const { chapter, mission } = useParams()
  if (chapter === 'matter' && mission === '1') return <Matter1 />
  return (
    <div className="screen">
      <div className="overlay">
        <h1>{`${chapter} · ${mission}`}</h1>
        <p>Mission placeholder</p>
        <Link to="/">Back to map</Link>
      </div>
    </div>
  )
}
