import { sound as sharedKit, type SoundKit } from '../../lib/audio'
import { save as realSave, type Save } from '../../lib/save'
import { createStore, type Store } from '../../lib/store'
import { rewardFor, type Reward } from '../../planet/reward'
import { Matter1Audio } from './audio'
import { fmt } from './format'
import { ionFrac, pT, TMIN } from './sim/argon'
import { heaterPower, heat, updraftOn } from './sim/heat'
import type { WinResult, Host } from './sim/host'
import { Moments, SLOW } from './sim/moments'
import { step } from './sim/particles'
import { syncIons, syncPhases } from './sim/phases'
import { starsFor, updateTardi } from './sim/player'
import { settle } from './sim/settle'
import { Sim } from './sim/state'
import { Toasts } from '../../lib/toasts'

/** what the game needs besides the screen: the sound kit (the shared one by default) and the save it reads and writes */
export interface GameOptions {
  kit?: SoundKit
  save?: Pick<Save, 'bestStars' | 'recordFinish'>
}

export type MoodKey = 'cold' | 'solid' | 'liquid' | 'gas' | 'plasma'

/** What the readout card shows; it changes about 11 times a second. */
export interface HudSnap {
  tK: string
  tC: string
  state: string
  stateBg: string
  ionPct: string
  /** 0..100 */
  ionW: number
  /** thermometer marker, 0..100 */
  mark: number
  hits: number
  /** ★★☆ */
  stars: string
}

const G = (a: string, b: string) => `linear-gradient(90deg,var(--${a}),var(--${b}))`

export const HINTS = [
  'Hint 1: a solid is a wall. What happens to a wall of frozen argon if you heat it?',
  'Hint 2: a liquid takes the shape of its container, and a solid keeps its shape. What shape would the pool freeze into? Stand somewhere safe first.',
  'Hint 3: the hot plate lever is on the right wall. Hot gas rises above the plate, and a curled-up tun is light enough to ride it.',
  'Hint 4: neutral gas does not conduct electricity, but plasma does. Keep heating, and protect Tardi while you wait.',
]

const KEY_MAP: Record<string, 'left' | 'right' | 'up' | 'down' | 'use'> = {
  ArrowLeft: 'left', a: 'left', A: 'left', ArrowRight: 'right', d: 'right', D: 'right',
  ArrowUp: 'up', w: 'up', W: 'up', ' ': 'up', ArrowDown: 'down', s: 'down', S: 'down', e: 'use', E: 'use',
}
export const keyFor = (key: string) => KEY_MAP[key]

/**
 * Matter 1, Into the states of matter, as one object: the sim, the state-change moments, sound and toasts.
 * It runs from the render loop (`update`, then the scene draws, then `afterDraw`), so React never sees a
 * frame. Overlays read the few stores below and register `onFrame` callbacks for per-frame drawing.
 */
export class Matter1Game {
  readonly sim: Sim
  readonly audio: Matter1Audio
  readonly toasts: Toasts
  readonly moments: Moments
  readonly hud: Store<HudSnap>
  readonly result: Store<WinResult | null> = createStore<WinResult | null>(null)
  /** set when the last win beat the best stars; the win card hands it to the planet view, which replays it once */
  reward: Reward | null = null

  /** the overlays need to put labels where world points are; the scene fills this in */
  project: (x: number, y: number) => [number, number] = () => [0, 0]
  readonly touch = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches

  /** real seconds since the screen opened */
  rclock = 0
  /** game speed: 1, or 0.3× for ~2 s when a moment card appears */
  ts = 1
  /** the mood colour key the scene tints toward (set by the readout, so it moves about 11 times a second) */
  mood: MoodKey = 'solid'
  /** ionized fraction of the argon, 0..1 (set every frame) */
  x = 0

  private hudT = 0
  private cardWasOpen = false
  private unsubCard: () => void = () => undefined
  private wasMelted = false
  private winTimer: ReturnType<typeof setTimeout> | undefined
  private readonly frameCbs = new Set<(rdt: number, dt: number) => void>()

  constructor({ kit, save = realSave }: GameOptions = {}) {
    this.audio = new Matter1Audio(kit ?? sharedKit)
    const host: Host = {
      emit: (e) => this.audio.event(e),
      toast: (m, ms) => this.toasts.show(m, ms),
      holdToast: (on) => this.toasts.hold(on),
      win: (r) => {
        // what this run adds to the best, for the planet view to replay; the save is written first-hand below
        this.reward = rewardFor('matter-1', save.bestStars('matter-1'), r.stars)
        save.recordFinish('matter-1', r.stars)
        clearTimeout(this.winTimer)
        this.winTimer = setTimeout(() => this.result.set(r), 600)
      },
    }
    this.sim = new Sim(host)
    this.toasts = new Toasts(() => this.rclock)
    this.moments = new Moments(this.sim, host, () => this.rclock)
    this.hud = createStore<HudSnap>(this.snapshot(0))
    // a card that closes (a tap, a key or its time) has its own soft sound
    this.unsubCard = this.moments.current.subscribe(() => {
      const open = this.moments.current.get() !== null
      if (this.cardWasOpen && !open) this.audio.cardClosed()
      this.cardWasOpen = open
    })
    this.reset()
  }

  /** Restart the mission: cold crystal wall, everything off, first-time cards again. */
  reset() {
    const s = this.sim
    s.reset()
    this.wasMelted = false
    this.moments.reset()
    this.ts = 1
    s.respawn()
    clearTimeout(this.winTimer)
    this.result.set(null)
    this.reward = null
    this.audio.reset()
    this.toasts.show('Get Tardi to the exit door, top right. The crystal wall is in the way. Levers change the temperature of the whole box.')
  }

  /** First half of a frame: step the simulation. Returns game dt and the ionized fraction. */
  update(rdt: number) {
    const s = this.sim
    this.rclock += rdt
    if (this.moments.slowT > 0) {
      this.moments.slowT -= rdt
      this.ts += (SLOW - this.ts) * Math.min(1, rdt * 12)
    } else this.ts += (1 - this.ts) * Math.min(1, rdt * 2.2)
    const dt = rdt * this.ts
    if (!s.won) heat(s, dt)
    syncPhases(s)
    const x = s.boil >= 1 ? ionFrac(s.T) : 0
    syncIons(s, x)
    for (let k = 0; k < 3; k++) step(s, dt / 3, k === 2)
    updateTardi(s, dt)
    s.keys.jumpP = 0
    s.keys.useP = 0
    settle(s, dt, rdt)
    this.x = x
    return { dt, x }
  }

  /** Second half, after the scene has drawn: overlays, the readout, teaching toasts, moments, sound. */
  afterDraw(rdt: number, dt: number, x: number) {
    const s = this.sim
    for (const cb of this.frameCbs) cb(rdt, dt)
    this.updateHud(x, this.rclock * 1000)
    this.teach(x)
    this.moments.update(x, rdt)
    this.audio.frame(s, dt, rdt, x)
  }

  /** per-frame overlay callback (labels, the zoom bubble, the card's canvases); returns an unsubscribe */
  onFrame(cb: (rdt: number, dt: number) => void) {
    this.frameCbs.add(cb)
    return () => void this.frameCbs.delete(cb)
  }

  private snapshot(x: number): HudSnap {
    const s = this.sim
    const [state, stateBg, mood] = this.stateOf(x)
    this.mood = mood
    const stars = starsFor(s.hitsN)
    return {
      tK: fmt(s.T) + ' K',
      tC: fmt(s.T - 273.15) + ' °C',
      state,
      stateBg,
      ionPct: (x * 100 < 10 ? (x * 100).toFixed(1) : Math.round(x * 100)) + '%',
      ionW: x * 100,
      mark: +(pT(s.T) * 100).toFixed(2),
      hits: s.hitsN,
      stars: '★'.repeat(stars) + '☆'.repeat(3 - stars),
    }
  }

  private updateHud(x: number, now: number) {
    if (now - this.hudT < 90) return
    this.hudT = now
    this.hud.set(this.snapshot(x))
  }

  /** name, background and mood colour of the argon's current state */
  stateOf(x: number): [string, string, MoodKey] {
    const s = this.sim
    if (s.melt === 0) return ['Solid', 'var(--solid)', s.T < 40 ? 'cold' : 'solid']
    if (s.melt < 1) return [heaterPower(s) < 0 ? 'Freezing' : 'Melting', G('solid', 'liquid'), 'solid']
    if (s.boil === 0) return ['Liquid', 'var(--liquid)', 'liquid']
    if (s.boil < 1) return [heaterPower(s) < 0 ? 'Condensing' : 'Boiling', G('liquid', 'gas'), 'liquid']
    if (x >= 0.5) return ['Plasma', 'var(--plasma)', 'plasma']
    if (x >= 0.004) return ['Ionizing gas', G('gas', 'plasma'), 'plasma']
    return ['Gas', 'var(--gas)', 'gas']
  }

  /** the one-line lessons that show once per run, and the door opening */
  private teach(x: number) {
    const s = this.sim
    if (s.melt === 1 && s.boil === 0) {
      this.wasMelted = true
      s.once('shape', 'The wall melted and spread into a flat pool. A liquid takes the shape of its container.')
    }
    if (this.wasMelted && s.melt === 0) s.once('flat', 'It froze flat! A solid keeps the shape the liquid had. That is a new floor.')
    if (updraftOn(s)) s.once('updraft', 'Hot gas rises above the hot plate: convection. Real tardigrades curl into a tun and get carried by the wind.')
    if (!s.doorOpen && x >= 0.5) {
      s.doorOpen = true
      s.host.emit({ type: 'door' })
      s.host.toast('Current flows through the plasma and the exit door opens. But the plasma shocks Tardi. Curl up, or cool it down first.', 7000)
    }
    if (s.T <= TMIN && s.melt === 0) s.once('cold', 'The freezer stops at 20 K. Colder still, argon would just stay solid. It never forms a Bose–Einstein condensate.')
  }

  // ---- input ----
  press(k: 'left' | 'right' | 'up' | 'down' | 'use', on: boolean) {
    const keys = this.sim.keys
    if (k === 'use') {
      if (on) keys.useP = 1
      return
    }
    if (k === 'up' && on && !keys.up) keys.jumpP = 1
    keys[k] = on ? 1 : 0
  }

  releaseAll() {
    const k = this.sim.keys
    k.left = k.right = k.up = k.down = 0
  }

  hint() {
    const s = this.sim
    this.audio.hint()
    this.toasts.show(HINTS[s.hintI % HINTS.length], 9000)
    s.hintI++
  }

  dispose() {
    clearTimeout(this.winTimer)
    this.toasts.dispose()
    this.unsubCard()
    this.audio.stop()
    this.frameCbs.clear()
  }
}
