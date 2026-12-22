import { sound, useMuted } from '../lib/audio'

/** One sound toggle for the music and the effects, remembered across visits. The audio starts here too if this is the first tap. */
export function SoundToggle({ className = 'soundtoggle' }: { className?: string }) {
  const muted = useMuted()
  return (
    <button
      className={className}
      aria-pressed={!muted}
      aria-label={muted ? 'Sound is off. Turn it on' : 'Sound is on. Turn it off'}
      title={muted ? 'Sound off' : 'Sound on'}
      onClick={() => {
        sound.init()
        sound.setMuted(!muted)
        if (muted) sound.play('button')
      }}
    >
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" fillOpacity=".25" />
        {muted ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />}
      </svg>
    </button>
  )
}
