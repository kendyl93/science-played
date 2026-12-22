import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom'
import { CHAPTERS, missionPath, type ChapterInfo } from '../data/chapters'
import { save, useSave } from '../lib/save'
import { useStore } from '../lib/store'
import { veil } from '../lib/veil'
import { preloadMission } from '../missions'
import { PlanetController, type UiState } from '../planet/controller'
import { Lock } from '../planet/Lock'
import { PlanetStage, type PlanetStageApi } from '../planet/PlanetStage'
import { reward } from '../planet/reward'
import type { StopScreen } from '../planet/scene'
import { createPlanetSfx } from '../planet/sfx'
import type { StopView } from '../planet/stops'
import '../planet/planet.css'

/** `#/matter`: the surface of a chapter's planet. Chapters with no built mission have no planet view yet. */
export function PlanetScreen() {
  const { chapter: id } = useParams()
  const chapter = CHAPTERS.find((c) => c.id === id && c.missions.some((m) => m.built))
  if (!chapter) return <Navigate to="/" replace />
  return <PlanetView key={chapter.id} chapter={chapter} />
}

const stars = (n: number) => [1, 2, 3].map((i) => i <= n)

/** What a stop says, for a screen reader. */
function describe(v: StopView, chapter: ChapterInfo) {
  const head = `${chapter.title} ${v.number}, ${v.title}`
  if (v.kind === 'locked') return `${head}, locked`
  if (v.kind === 'soon') return `${head}, coming soon`
  if (v.kind === 'stars') return `${head}, ${v.stars} of 3 stars`
  return `${head}, not played yet`
}

function PlanetView({ chapter }: { chapter: ChapterInfo }) {
  const s = useSave()
  const navigate = useNavigate()
  const location = useLocation()
  const [{ small, reduced }] = useState(() => ({
    small: Math.min(innerWidth, innerHeight) < 600,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
  }))
  // arrived by diving from the universe map (a haze to clear) or from somewhere else (a plain fade)?
  const fromMap = (location.state as { from?: string } | null)?.from === 'map'
  // read without consuming while rendering; the effect below takes it, so a reload or a revisit never replays it
  const [rewardIn] = useState(() => reward.peek())
  const sfx = useMemo(() => createPlanetSfx(), [])
  const stage = useRef<PlanetStageApi | null>(null)
  const labelEls = useRef<Record<string, HTMLElement | null>>({})
  const [ctl, setCtl] = useState<PlanetController | null>(null)
  const leaving = useRef(false)

  // cover the screen before the first paint, so nothing shows until the camera starts to come down
  useLayoutEffect(() => {
    veil.set(1, { tone: fromMap ? 'haze' : 'dark' })
  }, [fromMap])
  useEffect(() => void reward.take(), [])
  // fetch the built missions' code now, so Play does not wait on the network
  useEffect(() => chapter.missions.forEach((m) => m.built && preloadMission(m.id)), [chapter])
  useEffect(() => () => sfx.dispose(), [sfx])
  useEffect(() => {
    const title = document.title
    document.title = `${chapter.title} · Science, Played`
    return () => void (document.title = title)
  }, [chapter.title])

  // the first tap starts the audio (browsers need a gesture)
  useEffect(() => {
    const init = () => sfx.init()
    addEventListener('pointerdown', init, { once: true })
    addEventListener('keydown', init, { once: true })
    return () => {
      removeEventListener('pointerdown', init)
      removeEventListener('keydown', init)
    }
  }, [sfx])

  const fly = useCallback(() => {
    if (leaving.current) return
    leaving.current = true
    stage.current?.leave(() => navigate('/', { state: { from: chapter.id } }))
  }, [navigate, chapter.id])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.metaKey && !e.ctrlKey && !e.altKey) fly()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [fly])

  const play = useCallback(
    (v: StopView) => {
      if (leaving.current) return
      leaving.current = true
      const go = () => navigate(missionPath(chapter, chapter.missions.find((m) => m.id === v.id)!))
      if (reduced) return go()
      veil.set(1, { tone: 'dark', ms: 350 })
      window.setTimeout(go, 360)
    },
    [navigate, chapter, reduced],
  )

  // labels follow their stops every frame without a React render
  const onFrame = useCallback((screen: readonly StopScreen[]) => {
    for (const st of screen) {
      const el = labelEls.current[st.id]
      if (el) el.style.transform = `translate3d(${st.x.toFixed(1)}px, ${st.y.toFixed(1)}px, 0) translate(-50%, -100%)`
    }
  }, [])

  const built = chapter.missions.filter((m) => m.built)
  const got = built.reduce((n, m) => n + s.bestStars(m.id), 0)
  return (
    <div className={'screen planet' + (ctl ? ' ready' : '')} style={{ '--c': chapter.color } as React.CSSProperties}>
      <PlanetStage
        chapter={chapter}
        save={save}
        small={small}
        reduced={reduced}
        reward={rewardIn}
        soft={!fromMap}
        sfx={sfx}
        onReady={setCtl}
        onFrame={onFrame}
        apiRef={stage}
      />
      <header className="phead">
        <button className="back" onClick={fly} aria-label="Fly back to the universe map">
          <span aria-hidden="true">←</span> Map
        </button>
        <div className="ptitle">
          <h1>{chapter.title}</h1>
          <span className="ptotal" aria-label={`${got} of ${built.length * 3} stars`}>★ {got} / {built.length * 3}</span>
        </div>
      </header>
      {ctl && <StopLabels ctl={ctl} chapter={chapter} labelEls={labelEls} onPlay={play} />}
    </div>
  )
}

function StopLabels({
  ctl,
  chapter,
  labelEls,
  onPlay,
}: {
  ctl: PlanetController
  chapter: ChapterInfo
  labelEls: React.MutableRefObject<Record<string, HTMLElement | null>>
  onPlay(v: StopView): void
}) {
  const ui: UiState = useStore(ctl.ui)
  // the toast shows for a moment, then goes
  useEffect(() => {
    if (!ui.toast) return
    const t = window.setTimeout(() => ctl.clearToast(), 2600)
    return () => clearTimeout(t)
  }, [ui.toast, ctl])

  return (
    <>
      <div className="stops">
        {ui.stops.map((v) => {
          const here = ui.selected === v.id
          const ready = here && ui.arrived
          const canPlay = ready && v.built && v.unlocked
          const landedHere = ui.landed?.id === v.id ? ui.landed : null
          return (
            <div
              key={v.id}
              ref={(el) => void (labelEls.current[v.id] = el)}
              className={`stop ${v.kind}${here ? ' here' : ''}${ready ? ' ready' : ''}`}
            >
              <button className="stop-main" onClick={() => ctl.select(v.id)} aria-label={describe(v, chapter)} aria-current={here ? 'location' : undefined}>
                <span className="sname">
                  <b className="snum">{v.number}</b>
                  <span className="stitle">{v.title}</span>
                </span>
                <span className="sstate">
                  {v.kind === 'locked' && (
                    <>
                      <Lock breaking={ui.breaking === v.id} /> <span>locked</span>
                    </>
                  )}
                  {v.kind === 'play' && !canPlay && <span className="splay">play</span>}
                  {v.kind === 'play' && canPlay && <span className="splay">ready</span>}
                  {v.kind === 'soon' && <span className="ssoon">coming soon</span>}
                  {v.kind === 'stars' && (
                    <span className="sstars" aria-hidden="true">
                      {stars(v.stars).map((on, i) => (
                        <i key={i} className={on ? (landedHere?.n === i + 1 ? 'on land' : 'on') : ''} data-seq={landedHere?.n === i + 1 ? landedHere.seq : undefined}>
                          ★
                        </i>
                      ))}
                    </span>
                  )}
                </span>
              </button>
              {canPlay && (
                <button className="stop-play" onClick={() => onPlay(v)}>
                  {v.stars > 0 ? 'Play again' : 'Play'}
                </button>
              )}
            </div>
          )
        })}
      </div>
      <div className={'ptoast' + (ui.toast ? ' on' : '')} role="status" aria-live="polite">
        {ui.toast?.text}
      </div>
    </>
  )
}
