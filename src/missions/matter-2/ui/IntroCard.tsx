import { useNavigate } from 'react-router-dom'

/** The mission's name and what is on screen. Session 1 shows the atom only; the HUD arrives with the forge. */
export function IntroCard() {
  const navigate = useNavigate()
  return (
    <section className="card mission">
      <p className="tag">Science, Played · Matter · Mission 2</p>
      <h1>Into the atom</h1>
      <p>Carbon: 6 protons, 6 neutrons, 6 electrons. Drag to turn it.</p>
      <div className="row">
        <button className="alt" onClick={() => navigate('/matter')}>← Planet</button>
      </div>
    </section>
  )
}
