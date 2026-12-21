import { Link, useParams } from 'react-router-dom'

// Placeholder: mission 1 is ported into src/missions/matter-1/ in build step 2.
// Until then it links to the vanilla build in lab/.
export function MissionScreen() {
  const { chapter, mission } = useParams()
  const isMatter1 = chapter === 'matter' && mission === '1'
  return (
    <div className="screen">
      <div className="overlay">
        <h1>{isMatter1 ? "Tardi's crossing" : `${chapter} · ${mission}`}</h1>
        <p>Mission placeholder</p>
        {isMatter1 && <a href={`${import.meta.env.BASE_URL}lab/matter-1-vanilla.html`}>Play Matter, mission 1</a>}
        <Link to="/">Back to map</Link>
      </div>
    </div>
  )
}
