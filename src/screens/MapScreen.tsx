import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { CHAPTERS, type ChapterId, type ChapterInfo } from '../data/chapters'
import { sound } from '../lib/audio'
import { useSave, type Save } from '../lib/save'
import { veil } from '../lib/veil'
import { MapStage, type MapStageApi } from '../map/MapStage'
import { ResetControl } from '../map/ResetControl'
import type { ScreenSlot } from '../map/scene'
import { markTitleSeen, titleSeen } from '../map/session'
import '../map/map.css'

/** What a planet's label says: the chapter, then its saved stars, or "coming soon" when no mission is built. */
function chapterLine(c: ChapterInfo, save: Save) {
  const built = c.missions.filter((m) => m.built)
  if (built.length === 0) return { lit: false, text: 'coming soon', aria: `${c.title}, coming soon` }
  const got = built.reduce((n, m) => n + save.bestStars(m.id), 0)
  const max = built.length * 3
  return { lit: true, text: `★ ${got} / ${max}`, aria: `${c.title}, ${got} of ${max} stars` }
}

/**
 * The opening screen: a universe of five chapter planets. The 3D scene is `map/`; this component adds the title,
 * the labels (real buttons, so keyboards and screen readers can reach every planet), the toast and the reset control.
 */
export function MapScreen() {
  const save = useSave()
  const navigate = useNavigate()
  // coming back from a planet view the camera starts down on that planet and pulls out; the router state says which
  const arriveFrom = (useLocation().state as { from?: string } | null)?.from
  const [from] = useState(() => CHAPTERS.find((c) => c.id === arriveFrom)?.id)
  const [{ small, reduced }] = useState(() => ({
    small: Math.min(innerWidth, innerHeight) < 600,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
  const [titleOpen, setTitleOpen] = useState(() => !titleSeen())
  const [hover, setHover] = useState<ChapterId | null>(null)
  const [flying, setFlying] = useState(false)
  const [toast, setToast] = useState({ text: '', on: false })
  const stage = useRef<MapStageApi | null>(null)
  const labelEls = useRef<Partial<Record<ChapterId, HTMLElement | null>>>({})
  const toastTimer = useRef<number>(0)

  // plain visits start with the veil down; a pull-out from a planet keeps it up until the camera is moving
  useLayoutEffect(() => {
    if (!from) veil.set(0, { ms: 300 })
  }, [from])

  // this screen's few sounds are fetched now; they play once the first tap has started the audio
  useEffect(() => sound.want('ui'), [])

  const dismissTitle = useCallback(() => {
    sound.play('mapTap')
    markTitleSeen()
    setTitleOpen(false)
  }, [])
  // the first key press dismisses the title as well as the first tap
  useEffect(() => {
    if (!titleOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.key === 'Tab' || e.key === 'Shift') return
      dismissTitle()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [titleOpen, dismissTitle])
  useEffect(() => () => clearTimeout(toastTimer.current), [])

  const onPick = useCallback((id: ChapterId) => {
    const chapter = CHAPTERS.find((c) => c.id === id)!
    if (chapter.missions.some((m) => m.built)) {
      // fly the camera down onto the planet; when it fills the screen, the planet view takes over
      setFlying(true)
      sound.play('mapDive')
      setToast((t) => ({ ...t, on: false }))
      stage.current?.dive(id, () => navigate(`/${id}`, { state: { from: 'map' } }))
      return
    }
    sound.play('toast')
    setToast({ text: `${chapter.title} is coming soon`, on: true })
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast((t) => ({ ...t, on: false })), 2400)
  }, [navigate])

  // labels follow their planets every frame without a React render
  const onFrame = useCallback((screen: readonly ScreenSlot[]) => {
    for (const s of screen) {
      const el = labelEls.current[s.id]
      if (el) el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${(s.y + s.r * 1.2 + 8).toFixed(1)}px, 0) translateX(-50%)`
    }
  }, [])

  return (
    <div className={'screen map' + (titleOpen ? ' titled' : '') + (flying ? ' flying' : '') + (from ? ' arriving' : '')}>
      <MapStage small={small} reduced={reduced} arriveFrom={from} onPick={onPick} onHover={setHover} onFrame={onFrame} apiRef={stage} />

      <div className={'labels' + (titleOpen ? '' : ' on')}>
        {CHAPTERS.map((c) => {
          const line = chapterLine(c, save)
          return (
            <button
              key={c.id}
              ref={(el) => void (labelEls.current[c.id] = el)}
              className={'plabel' + (line.lit ? ' lit' : ' dim') + (hover === c.id ? ' hot' : '')}
              style={{ '--c': c.color } as React.CSSProperties}
              aria-label={line.aria}
              tabIndex={titleOpen || flying ? -1 : 0}
              disabled={flying}
              onClick={() => onPick(c.id)}
              onPointerEnter={(e) => e.pointerType === 'mouse' && stage.current?.setHover(c.id)}
              onPointerLeave={(e) => e.pointerType === 'mouse' && stage.current?.setHover(null)}
            >
              <span className="pname">{c.title}</span>
              <span className="psub">{line.text}</span>
            </button>
          )
        })}
      </div>

      <ResetControl />
      <div className={'toast' + (toast.on ? ' on' : '')} role="status" aria-live="polite">{toast.text}</div>

      <div
        className={'title' + (titleOpen ? '' : ' off')}
        onClick={dismissTitle}
        role={titleOpen ? 'button' : undefined}
        tabIndex={titleOpen ? 0 : undefined}
        aria-label={titleOpen ? 'Science, Played. Tap anywhere to begin' : undefined}
      >
        <h1>Science, Played</h1>
        <p className="tag">A puzzle game where the science is real</p>
        <p className="hint">Tap anywhere to begin</p>
      </div>
    </div>
  )
}
