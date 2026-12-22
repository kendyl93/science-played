import { Suspense, useEffect, useLayoutEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CHAPTERS } from '../data/chapters'
import { save } from '../lib/save'
import { veil } from '../lib/veil'
import { MISSIONS } from '../missions'

// Missions are screens of the one app, routed by hash: #/matter/1 is Matter, mission 1. The registry maps a mission's id to its screen.
export function MissionScreen() {
  const { chapter, mission } = useParams()
  const info = CHAPTERS.find((c) => c.id === chapter)?.missions.find((m) => String(m.number) === mission)
  const Mission = info && MISSIONS[info.id]

  // the planet view fades out to dark when "play" is pressed; clear it here, whichever way this screen was reached
  useLayoutEffect(() => void veil.set(0, { tone: 'dark', ms: 500 }), [])
  // the hero stands on the mission last played when the planet view opens
  useEffect(() => {
    if (info?.built) save.setLastPlayed(info.id)
  }, [info])

  if (Mission)
    return (
      <Suspense fallback={<div className="screen" />}>
        <Mission />
      </Suspense>
    )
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
