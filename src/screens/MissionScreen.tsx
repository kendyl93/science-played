import { useEffect, useLayoutEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CHAPTERS } from '../data/chapters'
import { save } from '../lib/save'
import { veil } from '../lib/veil'
import { Matter1 } from '../missions/matter-1'

// Missions are screens of the one app, routed by hash: #/matter/1 is Matter, mission 1.
export function MissionScreen() {
  const { chapter, mission } = useParams()
  const info = CHAPTERS.find((c) => c.id === chapter)?.missions.find((m) => String(m.number) === mission)

  // the planet view fades out to dark when "play" is pressed; clear it here, whichever way this screen was reached
  useLayoutEffect(() => void veil.set(0, { tone: 'dark', ms: 500 }), [])
  // the hero stands on the mission last played when the planet view opens
  useEffect(() => {
    if (info?.built) save.setLastPlayed(info.id)
  }, [info])

  if (chapter === 'matter' && mission === '1') return <Matter1 />
  return (
    <div className="screen">
      <div className="overlay">
        <h1>{`${chapter} · ${mission}`}</h1>
        <p>Mission placeholder</p>
        <Link to={info ? `/${chapter}` : '/'}>Back to map</Link>
      </div>
    </div>
  )
}
