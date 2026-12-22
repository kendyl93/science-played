import type { ChapterInfo } from '../data/chapters'
import type { Save } from '../lib/save'
import { createStore, type Store } from '../lib/store'
import type { Reward } from './reward'
import { UNLOCK_LENGTH, heroSpot, rewardBeats, stopViews, type StopView } from './stops'
import type { StopState } from './pads'
import type { PlanetPath } from './path'
import { Walker } from './walker'

/** What the planet view's world must offer the controller. `PlanetWorld` fits it; a test passes a fake. */
export interface WorldPort {
  readonly path: PlanetPath
  placeHero(s: number): void
  setHero(s: number, v: number): void
  setStop(index: number, state: StopState, lock: number, selected: boolean): void
  snapStops(): void
  setLane(done: number, reach: number, pulse: number): void
  burst(index: number, kind: 'star' | 'unlock'): void
}

/** Sound effects the controller asks for; the screen supplies them (a test passes nothing). */
export interface Sfx {
  star(n: number): void
  unlock(): void
  /** one footfall of the hero's walk */
  step?(): void
  /** a stop was picked (open) */
  tap?(): void
  /** a locked stop was picked */
  locked?(): void
}

/** the hero's footfalls: one every this many units of the path walked */
export const STEP_LEN = 1.5

/** What the screen draws as DOM: the stops' labels, the play button, the toast. */
export interface UiState {
  stops: StopView[]
  /** the stop the hero stands on or is walking to */
  selected: string
  /** the hero stands on `selected` */
  arrived: boolean
  /** a reward is playing */
  rewarding: boolean
  /** a star has just landed on a stop: `seq` changes with every one, so the label can replay its animation */
  landed: { id: string; n: number; seq: number } | null
  /** a stop whose lock is breaking right now */
  breaking: string | null
  /** a short message; `seq` changes with every one */
  toast: { text: string; seq: number } | null
}

const stateOf = (v: StopView): StopState => (!v.unlocked ? 'locked' : v.stars > 0 ? 'done' : 'open')

/**
 * The planet view's behaviour, apart from drawing: which stop the hero stands on, walking to a picked stop, and the
 * reward when a mission has just been finished (stars land one by one, the next lock breaks). It runs from the render
 * loop (`update`), driven by frame time, so it pauses with the tab. The screen reads `ui` and calls `select`.
 */
export class PlanetController {
  readonly ui: Store<UiState>
  private readonly walker: Walker
  private readonly stopIdx: Map<string, number>
  private stops: StopView[]
  private rewardClock = 0
  private readonly beats
  private beatAt = 0
  private seq = 0
  /** the unlock in progress: seconds into it, and the stops it runs between */
  private unlock: { id: string; t: number; fromS: number; toS: number; broke: boolean } | null = null
  /** the lock's closedness per stop, 1 shut .. 0 open; only moves during an unlock */
  private readonly lock: number[]
  private pulse = -100
  private laneReach = 0
  private pendingReward: Reward | null
  /** path walked since the last footfall */
  private stride = 0

  constructor(
    private readonly chapter: ChapterInfo,
    private readonly world: WorldPort,
    private readonly save: Save,
    reward: Reward | null,
    private readonly sfx: Sfx | null = null,
  ) {
    const path = world.path
    this.pendingReward = reward
    this.stops = stopViews(chapter, save, reward)
    this.stopIdx = new Map(chapter.missions.map((m, i) => [m.id, i]))
    this.lock = this.stops.map((v) => (v.unlocked ? 0 : 1))
    this.beats = reward ? rewardBeats(chapter, reward) : []
    // the hero stands where the last mission was played; after a run, that is the mission just finished
    const spot = reward && this.stopIdx.has(reward.mission) ? reward.mission : heroSpot(chapter, save)
    this.walker = new Walker(path.stopS[this.stopIdx.get(spot) ?? 0])
    this.laneReach = this.reachOf(this.stops)
    this.ui = createStore<UiState>({ stops: this.stops, selected: spot, arrived: true, rewarding: this.beats.length > 0, landed: null, breaking: null, toast: null })
    world.placeHero(this.walker.s)
    this.sync()
    world.snapStops()
  }

  get rewarding() {
    return this.pendingReward !== null
  }

  /** the arc length up to which the lane is open: the furthest unlocked stop */
  private reachOf(stops: StopView[]) {
    let s = 0
    stops.forEach((v, i) => {
      if (v.unlocked) s = Math.max(s, this.world.path.stopS[i])
    })
    return s
  }

  private doneOf(stops: StopView[]) {
    let s = -10
    stops.forEach((v, i) => {
      if (v.stars > 0) s = Math.max(s, this.world.path.stopS[i])
    })
    return s
  }

  private patch(p: Partial<UiState>) {
    this.ui.set({ ...this.ui.get(), ...p })
  }

  /** push the current state to the world */
  private sync() {
    const sel = this.ui.get().selected
    this.stops.forEach((v, i) => this.world.setStop(i, stateOf(v), this.lock[i], v.id === sel))
    this.world.setLane(this.doneOf(this.stops), this.laneReach, this.pulse)
  }

  private toast(text: string) {
    this.patch({ toast: { text, seq: ++this.seq } })
  }

  /** Pick a stop: walk to it if it is open, otherwise say what unlocks it. */
  select(id: string) {
    const i = this.stopIdx.get(id)
    if (i === undefined) return
    if (this.rewarding) this.finishReward()
    const v = this.stops[i]
    if (!v.unlocked) {
      this.sfx?.locked?.()
      const before = this.chapter.missions[i - 1]
      this.toast(before ? `Finish "${before.title}" to open this one` : 'Locked')
      return
    }
    this.sfx?.tap?.()
    const s = this.world.path.stopS[i]
    this.patch({ selected: id, arrived: false })
    if (Math.abs(this.walker.s - s) < 0.05 && !this.walker.walking) this.patch({ arrived: true })
    else this.walker.walkTo(s)
    this.sync()
  }

  /** Jump to the end of the reward: every star landed, the lock open. */
  finishReward() {
    if (!this.pendingReward) return
    this.pendingReward = null
    this.unlock = null
    this.pulse = -100
    this.stops = stopViews(this.chapter, this.save)
    this.stops.forEach((v, i) => (this.lock[i] = v.unlocked ? 0 : 1))
    this.laneReach = this.reachOf(this.stops)
    this.patch({ stops: this.stops, rewarding: false, breaking: null })
    this.sync()
  }

  update(dt: number) {
    // the hero's walk
    if (this.walker.walking) {
      const from = this.walker.s
      const arrived = this.walker.update(dt)
      // a footfall for each stretch of path the hero covers
      this.stride += Math.abs(this.walker.s - from)
      while (this.stride >= STEP_LEN) {
        this.stride -= STEP_LEN
        this.sfx?.step?.()
      }
      if (arrived) this.stride = 0
      if (arrived) this.patch({ arrived: true })
    }
    this.world.setHero(this.walker.s, this.walker.v)

    if (this.pendingReward) this.stepReward(dt)
    this.sync()
  }

  private stepReward(dt: number) {
    this.rewardClock += dt
    const beats = this.beats
    while (this.beatAt < beats.length && beats[this.beatAt].at <= this.rewardClock) {
      const b = beats[this.beatAt++]
      const i = this.stopIdx.get(b.mission)!
      if (b.kind === 'star') {
        this.stops = this.stops.map((v, k) => (k === i ? { ...v, stars: b.stars, kind: 'stars' as const } : v))
        this.patch({ stops: this.stops, landed: { id: b.mission, n: b.stars, seq: ++this.seq } })
        this.world.burst(i, 'star')
        this.sfx?.star(b.stars)
      } else {
        const from = this.stopIdx.get(this.pendingReward!.mission)!
        this.unlock = { id: b.mission, t: 0, fromS: this.world.path.stopS[from], toS: this.world.path.stopS[i], broke: false }
      }
    }
    const u = this.unlock
    if (u) {
      u.t += dt
      const i = this.stopIdx.get(u.id)!
      // 0..1.0 s: a bright pulse runs along the lane to the locked stop, opening it behind it
      const k = Math.min(1, u.t / 1.0)
      const e = k * k * (3 - 2 * k)
      this.pulse = u.fromS + (u.toS - u.fromS) * e
      this.laneReach = Math.max(this.laneReach, this.pulse)
      // 1.0 s: the lock breaks; the cage lifts and falls apart over the next 0.7 s
      if (u.t >= 1.0 && !u.broke) {
        u.broke = true
        this.patch({ breaking: u.id })
        this.world.burst(i, 'unlock')
        this.sfx?.unlock()
      }
      if (u.broke) this.lock[i] = Math.max(0, 1 - (u.t - 1.0) / 0.7)
      if (u.t >= UNLOCK_LENGTH - 0.2 && this.stops[i].kind === 'locked') {
        // the stop now reads as open: "play", or "coming soon" for a mission not built yet
        this.stops = stopViews(this.chapter, this.save)
        this.patch({ stops: this.stops })
      }
      if (u.t >= UNLOCK_LENGTH) {
        this.unlock = null
        this.pulse = -100
      }
    }
    if (this.beatAt >= beats.length && !this.unlock) {
      // every beat has played; give the last one a moment to settle, then hand over to normal play
      if (this.rewardClock > (beats.length ? beats[beats.length - 1].at : 0) + 1.0) {
        this.pendingReward = null
        this.stops = stopViews(this.chapter, this.save)
        this.patch({ stops: this.stops, rewarding: false, breaking: null })
      }
    }
  }

  /** the toast has been shown */
  clearToast() {
    if (this.ui.get().toast) this.patch({ toast: null })
  }
}
