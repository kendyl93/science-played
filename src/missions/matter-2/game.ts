import { createStore, type Store } from '../../lib/store'
import { Toasts } from '../../lib/toasts'
import { Orbit } from './orbit'
import type { OrbitalId } from './sim/atom'
import { Bot } from './sim/bot'
import { starsFor } from './sim/elements'
import { Forge, type BounceKind, type ForgeEvent, type HitKind, type Kind, type Setting } from './sim/forge'
import { flyTo, pickAt, type Projector } from './sim/pick'
import { BOUNCES, HINTS, HITS, LOCKED, WELCOME, withKeys } from './texts'
import type { Reward } from '../../planet/reward'

/** What the stage measures about itself, for scripted checks (`window.__m2.stats` with `?debug`). */
export interface Stats {
  /** the pixel ratio the renderer draws at */
  dpr: number
  /** phone-sized: fewer specks, bloom at half resolution, multisampling off */
  small: boolean
  /** meshes and point clouds the scene draws */
  objects: number
  /** draw calls of the last frame, post-processing passes included */
  calls: number
  /** the three.js shader programs that failed to compile (0 when all is well) */
  shaderErrors: number
}

/** What the readout shows; rebuilt when something in it changes, about 10 times a second at most. */
export interface HudSnap {
  z: number
  symbol: string
  name: string
  protons: number
  neutrons: number
  electrons: number
  orbitals: Record<OrbitalId, number>
  slips: number
  /** ★★☆ */
  stars: string
  setting: Setting
  carry: Kind | null
  /** bumps each time a locked setting is tried, so the button can shake */
  lockSeq: number
  won: boolean
}

export interface CardView {
  kind: BounceKind
  title: string
  why: string
}
export interface ChipView {
  text: string
  on: boolean
}
export interface WinResult {
  slips: number
  stars: number
  secs: number
}

/** a first-time card slows the game to this for a moment */
const SLOW = 0.3
/** the keys that move Tardi: camera-relative, so `fwd` is into the screen */
export interface Move {
  fwd: number
  right: number
  up: number
}

/**
 * Matter 2, Into the atom, as one object: the forge rules, the orbiting camera, the cards and the clock. It runs from the
 * render loop (`update`, then the scene draws), so React never sees a frame. Overlays read the few stores below.
 * With `?debug`, `window.__m2` is this object: `forge` is the rules and `bot` plays them (`bot.forgeNeon()`).
 */
export class Matter2Game {
  readonly forge = new Forge()
  readonly bot = new Bot(this.forge)
  readonly orbit: Orbit
  readonly small: boolean
  readonly reduced: boolean
  readonly toasts: Toasts
  readonly hud: Store<HudSnap>
  readonly card: Store<CardView | null> = createStore<CardView | null>(null)
  readonly chip: Store<ChipView> = createStore<ChipView>({ text: '', on: false })
  readonly result: Store<WinResult | null> = createStore<WinResult | null>(null)
  /** what a win adds to the best, for the planet view to replay; session 3 saves it */
  reward: Reward | null = null
  readonly stats: Stats = { dpr: 1, small: false, objects: 0, calls: 0, shaderErrors: 0 }
  readonly touch = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches

  /** where world points land on screen; the scene fills this in */
  project: Projector = () => null
  /** the held keys, camera-relative */
  readonly keys: Move = { fwd: 0, right: 0, up: 0 }
  private readonly frameCbs = new Set<() => void>()

  /** real seconds since the screen opened */
  rclock = 0
  /** game speed: 1, or 0.3 for about 2 s when a first-time card appears */
  ts = 1
  private slowT = 0
  private hudT = 0
  private hudKey = ''
  private lockSeq = 0
  private chipTimer: ReturnType<typeof setTimeout> | undefined
  private winTimer: ReturnType<typeof setTimeout> | undefined
  private cardTimer: ReturnType<typeof setTimeout> | undefined
  private readonly seen = new Set<string>()

  constructor({ small, reduced }: { small: boolean; reduced: boolean }) {
    this.small = small
    this.reduced = reduced
    this.stats.small = small
    // a 3/4 view that turns by itself, slowly (one turn in about three minutes); not at all with reduced motion
    this.orbit = new Orbit({ azimuth: 0.62, elevation: 0.4, target: [0.6, 0.2, 0], autoSpeed: reduced ? 0 : 0.0335 })
    this.toasts = new Toasts(() => this.rclock)
    this.forge.on((e) => this.onEvent(e))
    this.hud = createStore<HudSnap>(this.snapshot())
    this.say(WELCOME, 11000)
  }

  /** Restart the mission: hydrogen, nothing carried, first-time cards again. */
  reset() {
    clearTimeout(this.winTimer)
    clearTimeout(this.cardTimer)
    clearTimeout(this.chipTimer)
    this.seen.clear()
    this.ts = 1
    this.slowT = 0
    this.card.set(null)
    this.chip.set({ text: '', on: false })
    this.result.set(null)
    this.reward = null
    this.forge.reset()
    this.refreshHud(true)
    this.say(WELCOME, 11000)
  }

  /** First half of a frame, before the scene draws: the camera and the rules. */
  update(rdt: number) {
    this.rclock += rdt
    this.orbit.update(rdt)
    if (this.slowT > 0) {
      this.slowT -= rdt
      this.ts += (SLOW - this.ts) * Math.min(1, rdt * 12)
    } else this.ts += (1 - this.ts) * Math.min(1, rdt * 2.2)

    // the keys push Tardi relative to the camera: W is into the screen, D to its right
    const az = this.orbit.azimuth, k = this.keys
    const f: [number, number] = [-Math.sin(az), -Math.cos(az)], r: [number, number] = [Math.cos(az), -Math.sin(az)]
    this.forge.move = [f[0] * k.fwd + r[0] * k.right, k.up, f[1] * k.fwd + r[1] * k.right]
    this.forge.step(rdt * this.ts)
    this.refreshHud(false)
  }

  /** Second half of a frame, after the scene has drawn: the overlays that follow world points. */
  afterDraw() {
    for (const cb of this.frameCbs) cb()
  }

  /** per-frame overlay callback (the orbital labels); returns an unsubscribe */
  onFrame(cb: () => void) {
    this.frameCbs.add(cb)
    return () => void this.frameCbs.delete(cb)
  }

  // ---- input ----

  /** A tap or click at screen point (sx, sy): fly to whatever is there. */
  tap(sx: number, sy: number) {
    flyTo(this.forge, pickAt(this.forge, this.project, sx, sy))
  }

  setSetting(s: Exclude<Setting, 'off'> | 'off') {
    this.forge.setSetting(s)
  }
  toggle(s: Exclude<Setting, 'off'>) {
    this.forge.toggle(s)
  }
  release() {
    this.forge.release()
  }
  releaseKeys() {
    this.keys.fwd = this.keys.right = this.keys.up = 0
  }
  dismissCard() {
    clearTimeout(this.cardTimer)
    this.card.set(null)
  }

  /** a toast, with its key hints kept or dropped to suit the device */
  private say(msg: string, ms: number) {
    this.toasts.show(withKeys(msg, this.touch), ms)
  }

  // ---- events from the rules ----

  private onEvent(e: ForgeEvent) {
    switch (e.type) {
      case 'bounce':
        this.bounced(e.kind)
        break
      case 'hit':
        this.hit(e.kind)
        break
      case 'locked':
        this.lockSeq++
        this.say(e.wanted === 'tun' ? LOCKED.tun : LOCKED.charge, 4000)
        this.refreshHud(true)
        break
      case 'hint': {
        const key = 'hint:' + e.hint + (e.hint === 'pull' ? e.kind : '')
        if (this.seen.has(key)) break
        this.seen.add(key)
        this.say(HINTS[e.hint](e.kind), 6500)
        break
      }
      case 'win':
        this.refreshHud(true)
        clearTimeout(this.winTimer)
        this.winTimer = setTimeout(() => this.result.set({ slips: this.forge.slips, stars: this.forge.stars, secs: Math.round(this.forge.secs) }), 900)
        break
      default:
        this.refreshHud(true)
    }
  }

  private bounced(kind: BounceKind) {
    const b = BOUNCES[kind], first = !this.seen.has('bounce:' + kind)
    this.seen.add('bounce:' + kind)
    this.refreshHud(true)
    if (first) {
      // the first time: slow down, and say why in one sentence
      this.slowT = 2
      this.card.set({ kind, title: b.title, why: b.why })
      clearTimeout(this.cardTimer)
      this.cardTimer = setTimeout(() => this.card.set(null), 12000)
      return
    }
    this.chip.set({ text: b.chip, on: true })
    clearTimeout(this.chipTimer)
    this.chipTimer = setTimeout(() => this.chip.set({ ...this.chip.get(), on: false }), 2200)
  }

  private hit(kind: HitKind) {
    const first = !this.seen.has('hit:' + kind)
    this.seen.add('hit:' + kind)
    this.refreshHud(true)
    this.say(first ? HITS[kind].first : HITS[kind].again, first ? 8000 : 4000)
  }

  // ---- the readout ----

  private snapshot(): HudSnap {
    const f = this.forge, el = f.element
    const stars = starsFor(f.slips)
    return {
      z: f.protons,
      symbol: el.symbol,
      name: el.name,
      protons: f.protons,
      neutrons: f.neutrons,
      electrons: f.electronCount,
      orbitals: { ...f.electrons },
      slips: f.slips,
      stars: '★'.repeat(stars) + '☆'.repeat(3 - stars),
      setting: f.tardi.setting,
      carry: f.tardi.carry?.kind ?? null,
      lockSeq: this.lockSeq,
      won: f.won,
    }
  }

  private refreshHud(now: boolean) {
    if (!now && this.rclock - this.hudT < 0.09) return
    this.hudT = this.rclock
    const s = this.snapshot(), key = JSON.stringify(s)
    if (key !== this.hudKey) {
      this.hudKey = key
      this.hud.set(s)
    }
  }

  dispose() {
    clearTimeout(this.winTimer)
    clearTimeout(this.cardTimer)
    clearTimeout(this.chipTimer)
    this.toasts.dispose()
    this.frameCbs.clear()
  }
}

