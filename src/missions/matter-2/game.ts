import { save as realSave, type Save } from '../../lib/save'
import { createStore, type Store } from '../../lib/store'
import { Toasts } from '../../lib/toasts'
import { rewardFor, type Reward } from '../../planet/reward'
import { Sound } from '../matter-1/audio'
import { Orbit } from './orbit'
import { playThrough, type Pause, type Report } from './script'
import type { Drive } from './scene'
import type { OrbitalId } from './sim/atom'
import { Bot } from './sim/bot'
import { Cards } from './sim/cards'
import { starsFor } from './sim/elements'
import { Finale } from './sim/finale'
import { Forge, type BounceKind, type ForgeEvent, type HitKind, type Kind, type Setting } from './sim/forge'
import { Intro, introMode, type IntroMode, type IntroPhase } from './sim/intro'
import { momentFor, momentKind, nucleusBefore, type MomentView } from './sim/moments'
import { flyTo, pickAt, type Projector } from './sim/pick'
import { BOUNCES, EXIT_OPEN, HINTS, HITS, LOCKED, WELCOME, withKeys } from './texts'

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

/** the key the save keeps for "the zoom intro has been seen" */
export const INTRO_SEEN = 'matter-2:intro'

/** What the intro overlay shows; changes a few times a second at most (the scale bar is drawn per frame, not here). */
export interface IntroSnap {
  mode: IntroMode
  phase: IntroPhase
  /** the stop whose card is up, or null */
  stop: number | null
  /** the first run shows a Skip button */
  skippable: boolean
}

/** what the game needs besides the screen: the save it reads and writes (the real one by default) and whether this is a restart */
export interface GameOptions {
  small: boolean
  reduced: boolean
  save?: Pick<Save, 'hasSeen' | 'markSeen' | 'bestStars' | 'recordFinish'>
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
  /** the one card slot: bounce cards, element moments and the neon card */
  readonly cards = new Cards()
  readonly chip: Store<ChipView> = createStore<ChipView>({ text: '', on: false })
  readonly result: Store<WinResult | null> = createStore<WinResult | null>(null)
  /** what the finish adds to the best, for the planet view to replay when the player goes back to the map */
  reward: Reward | null = null
  /** the zoom intro and the neon finale; the scene draws them, this steps them */
  readonly drive: Drive
  readonly introView: Store<IntroSnap>
  /** every element-change moment shown, in order, for scripted checks */
  readonly momentLog: MomentView[] = []
  readonly sound = new Sound()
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
  private readonly seen = new Set<string>()
  private readonly saved: NonNullable<GameOptions['save']>
  /** the intro has ended and the welcome has been said */
  private introHandled = false
  private introKey = ''
  /** what was last put into the nucleus ('p' or 'a'): an element change is undone by it to find the nucleus before */
  private lastPlaced: 'p' | 'a' = 'p'

  constructor({ small, reduced, save }: GameOptions) {
    this.small = small
    this.reduced = reduced
    this.saved = save ?? realSave
    // the first run plays the full intro; after that a 3 s version; reduced motion always gets the short one
    this.drive = { intro: new Intro(introMode({ seen: this.saved.hasSeen(INTRO_SEEN), reduced })), finale: new Finale() }
    this.stats.small = small
    // a 3/4 view that turns by itself, slowly (one turn in about three minutes); not at all with reduced motion
    this.orbit = new Orbit({ azimuth: 0.62, elevation: 0.4, target: [0.6, 0.2, 0], autoSpeed: reduced ? 0 : 0.0335 })
    this.toasts = new Toasts(() => this.rclock)
    this.forge.on((e) => this.onEvent(e))
    this.hud = createStore<HudSnap>(this.snapshot())
    this.introView = createStore<IntroSnap>(this.introSnap())
    if (this.drive.intro.done) this.introDone()
  }

  get finale() {
    return this.drive.finale
  }

  /** a scripted run from the first frame to the win card, in real time (`window.__m2.playThrough()` with `?debug`) */
  playThrough(pause?: Pause): Promise<Report> {
    return playThrough(this, pause)
  }

  /** Restart the mission: hydrogen, nothing carried, first-time cards again. */
  reset() {
    clearTimeout(this.chipTimer)
    this.seen.clear()
    this.ts = 1
    this.slowT = 0
    this.cards.reset()
    this.chip.set({ text: '', on: false })
    this.result.set(null)
    this.reward = null
    this.momentLog.length = 0
    this.lastPlaced = 'p'
    this.drive.finale.reset()
    this.toasts.hold(false)
    // a restart goes straight to the atom: no zoom
    this.drive.intro = new Intro('none')
    this.forge.reset()
    this.refreshHud(true)
    this.introDone()
    this.syncIntro()
  }

  /** First half of a frame, before the scene draws: the camera and the rules. */
  update(rdt: number) {
    this.rclock += rdt
    this.orbit.update(rdt)
    const intro = this.drive.intro
    if (!intro.done) {
      // the zoom and the fall: the forge waits
      intro.update(rdt)
      this.syncIntro()
      return
    }
    if (!this.introHandled) {
      this.introDone()
      this.syncIntro()
    }
    this.cards.update(rdt)
    if (this.slowT > 0) {
      this.slowT -= rdt
      this.ts += (SLOW - this.ts) * Math.min(1, rdt * 12)
    } else this.ts += (1 - this.ts) * Math.min(1, rdt * 2.2)

    // the keys push Tardi relative to the camera: W is into the screen, D to its right
    const az = this.orbit.azimuth, k = this.keys
    const f: [number, number] = [-Math.sin(az), -Math.cos(az)], r: [number, number] = [Math.cos(az), -Math.sin(az)]
    this.forge.move = [f[0] * k.fwd + r[0] * k.right, k.up, f[1] * k.fwd + r[1] * k.right]
    this.forge.step(rdt * this.ts)
    this.stepFinale(rdt)
    this.refreshHud(false)
  }

  /** The neon glow, the exit, and the end of the mission when Tardi goes through. */
  private stepFinale(rdt: number) {
    const fin = this.drive.finale
    this.sound.drone(fin.glow)
    const ev = fin.update(rdt, this.forge.tardi.pos)
    if (ev === 'card') this.cards.show({ type: 'finale' })
    else if (ev === 'open') {
      this.say(EXIT_OPEN, 12000)
      this.sound.sfx.door()
    } else if (ev === 'done') this.finish()
  }

  /** Tardi went through the exit: save the stars, queue the reward for the planet view, show the win card. */
  private finish() {
    const f = this.forge
    this.reward = rewardFor('matter-2', this.saved.bestStars('matter-2'), f.stars)
    this.saved.recordFinish('matter-2', f.stars)
    this.sound.sfx.win()
    // the win card has the screen: no card or toast stays behind it
    this.cards.clear()
    this.toasts.hold(true)
    this.result.set({ slips: f.slips, stars: f.stars, secs: Math.round(f.secs) })
  }

  /** the intro is over (ended, skipped, or there was none): remember it, and say the welcome */
  private introDone() {
    if (this.introHandled) return
    this.introHandled = true
    if (this.drive.intro.mode !== 'none') this.saved.markSeen(INTRO_SEEN)
    this.say(WELCOME, 11000)
  }

  /** how clearly a world point stands out from the nucleus on screen: 0 on top of it, 1 well clear (a quarter of the short side) */
  private apartOnScreen(p: [number, number, number]): number {
    const a = this.project(p), c = this.project([0, 0, 0])
    if (!a || !c) return 0
    return Math.min(1, Math.hypot(a[0] - c[0], a[1] - c[1]) / (0.25 * Math.min(innerWidth, innerHeight)))
  }

  private introSnap(): IntroSnap {
    const i = this.drive.intro
    return { mode: i.mode, phase: i.phase, stop: i.cardStop, skippable: i.mode === 'full' && i.phase !== 'done' }
  }

  private syncIntro() {
    const s = this.introSnap(), key = JSON.stringify(s)
    if (key === this.introKey) return
    this.introKey = key
    this.introView.set(s)
  }

  /** the Skip button, or a tap on the short intro */
  skipIntro() {
    this.drive.intro.skip()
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
    const intro = this.drive.intro
    if (!intro.done) {
      if (intro.mode === 'short') this.skipIntro()
      return
    }
    // once neon is made there is nothing left to pick: a tap flies to the exit, when it is open
    if (this.forge.won) this.flyToExit()
    else flyTo(this.forge, pickAt(this.forge, this.project, sx, sy))
  }

  /** fly Tardi to the exit the neon glow opened; false while there is none */
  flyToExit(): boolean {
    const fin = this.drive.finale
    return fin.state === 'open' && fin.exit ? this.forge.flyToExit(fin.exit) : false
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
    this.cards.dismiss()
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
      case 'placed':
        if (e.where === 'nucleus' && (e.kind === 'p' || e.kind === 'a')) this.lastPlaced = e.kind
        this.refreshHud(true)
        break
      case 'element':
        this.elementChanged(e.protons)
        this.refreshHud(true)
        break
      case 'win':
        // neon is made: the rules are over, the glow begins and opens an exit
        this.refreshHud(true)
        if (this.forge.tardi.setting !== 'off') this.forge.setSetting('off')
        this.drive.finale.start(this.forge.tardi.pos, (gap) => this.apartOnScreen(gap))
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
      this.cards.show({ type: 'bounce', kind, title: b.title, why: b.why })
      return
    }
    this.showChip(b.chip)
  }

  private showChip(text: string) {
    this.chip.set({ text, on: true })
    clearTimeout(this.chipTimer)
    this.chipTimer = setTimeout(() => this.chip.set({ ...this.chip.get(), on: false }), 2600)
  }

  /** An element change: a full card at helium, carbon and neon (the game slows), a small chip at beryllium and oxygen. */
  private elementChanged(z: number) {
    const kind = momentKind(z)
    if (!kind) return
    const after = { protons: this.forge.protons, neutrons: this.forge.neutrons }
    const m = momentFor(nucleusBefore(after, this.lastPlaced), after)
    this.momentLog.push(m)
    if (kind === 'card') {
      this.slowT = 2
      this.cards.show({ type: 'moment', moment: m })
      this.sound.sfx.moment()
    } else {
      this.showChip(m.chip)
      this.sound.sfx.chip()
    }
  }

  private hit(kind: HitKind) {
    const first = !this.seen.has('hit:' + kind)
    this.seen.add('hit:' + kind)
    this.refreshHud(true)
    this.sound.sfx.hit()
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
    clearTimeout(this.chipTimer)
    this.sound.close()
    this.toasts.dispose()
    this.frameCbs.clear()
  }
}

