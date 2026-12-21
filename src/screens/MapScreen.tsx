import { useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Link } from 'react-router-dom'
import { CHAPTERS, missionPath } from '../data/chapters'
import { useSave } from '../lib/save'

const starsText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

// Placeholder: the universe map arrives in build step 4. Until then it lists Matter's missions with the saved stars.
export function MapScreen() {
  const save = useSave()
  const [confirming, setConfirming] = useState(false)
  const matter = CHAPTERS[0]
  return (
    <div className="screen">
      <Canvas camera={{ position: [0, 0, 5], fov: 50 }}>
        <color attach="background" args={['#050b14']} />
        <ambientLight intensity={0.6} />
        <pointLight position={[3, 3, 4]} intensity={40} />
        <mesh>
          <sphereGeometry args={[1, 48, 32]} />
          <meshStandardMaterial color={matter.color} roughness={0.6} />
        </mesh>
      </Canvas>
      <div className="overlay">
        <h1>Science, Played</h1>
        <p>Map placeholder</p>
        <ul className="missions">
          {matter.missions.map((m) => {
            const best = save.bestStars(m.id)
            const open = save.isUnlocked(m.id)
            return (
              <li key={m.id}>
                <span className="mname">{`${matter.title} · ${m.number} · ${m.title}`}</span>
                {!open ? (
                  <span className="mstate" aria-label="locked">🔒 locked</span>
                ) : (
                  <>
                    {best > 0 && <span className="mstars" aria-label={`${best} of 3 stars`}>{starsText(best)}</span>}
                    {m.built ? <Link to={missionPath(matter, m)}>{best > 0 ? 'play again' : 'play'}</Link> : <span className="mstate">unlocked · coming soon</span>}
                  </>
                )}
              </li>
            )
          })}
        </ul>
        {confirming ? (
          <div className="reset">
            <span>Erase all stars and unlocks?</span>
            <button onClick={() => { save.resetProgress(); setConfirming(false) }}>Yes, reset</button>
            <button onClick={() => setConfirming(false)}>Keep</button>
          </div>
        ) : (
          <div className="reset">
            <button onClick={() => setConfirming(true)}>Reset progress</button>
          </div>
        )}
      </div>
    </div>
  )
}
