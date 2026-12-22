import { save as realSave, type Save } from '../../lib/save'
import { createStore, type Store } from '../../lib/store'
import { Toasts } from '../../lib/toasts'
import { rewardFor, type Reward } from '../../planet/reward'
import { sound as sharedKit, type SoundKit } from '../../lib/audio'
import { Matter2Audio } from './audio'
import { Follow, type Frame } from './follow'
import { playThrough, type Pause, type Report } from './script'
import type { Drive } from './scene'
import type { OrbitalId } from './sim/atom'
import { Bot } from './sim/bot'
import { Cards } from './sim/cards'
import { starsFor } from './sim/elements'
import { Finale } from './sim/finale'
import { Forge, FORGE, orbitalScore, TARDI_START, type BounceKind, type ForgeEvent, type HitKind, type Kind, type Setting } from './sim/forge'
import { goalFor, pointerTarget } from './sim/guide'
import { Hints, HINT_IDS, type HintId } from './sim/hints'
import { Intro, introMode, type IntroMode, type IntroPhase } from './sim/intro'
import { momentFor, momentKind, nucleusBefore, type MomentView } from './sim/moments'
import type { Vec3 } from './sim/atom'
import { flyTo, pickAt, type Caster, type Projector } from './sim/pick'
import { BOUNCES, EXIT_OPEN, HINT_TEXT, HINTS, HITS, LOCKED, WELCOME, withKeys } from './texts'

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
  /** the card on show (0 the drop, 1 the molecule, 2 the atom), or null; how far it has slid in is read each frame */
  card: number | null
  /** the first run shows a Skip button */
  skippable: boolean
}

/** the goal line at the top of the screen */
export interface GoalView {
  text: string
}
/** the first-run hint on show: which of the four (1 to 4) and what it says */
export interface HintView {
  id: HintId
  step: number
  text: string
}

/** the virtual joystick under the left thumb: the finger's start (ox, oy), the knob (kx, ky) in CSS pixels, and the push (x right, y forward, each -1 to 1) */
export interface Stick {
  active: boolean
  ox: number
  oy: number
  kx: number
  ky: number
  x: number
  y: number
}
/** how far the finger may pull the knob, CSS pixels */
export const STICK_R = 56
/** a push smaller than this share of the stick's reach is not a push */
const STICK_DEAD = 0.14

/** what the game needs besides the screen: the save it reads and writes (the real one by default) and whether this is a restart */
export interface GameOptions {
  small: boolean
  reduced: boolean
  save?: Pick<Save, 'hasSeen' | 'markSeen' | 'bestStars' | 'recordFinish'>
  /** the sound kit (the shared one by default; a test passes its own) */
  kit?: SoundKit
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

/** the view at the start of a run: from Tardi's start toward the nucleus, a little above level */
const START_VIEW = { yaw: Math.atan2(TARDI_START[0], TARDI_START[2]), pitch: -0.12 }
const clamp1 = (v: number) => Math.min(1, Math.max(-1, v))
const smooth01 = (x: number) => {
  const k = Math.min(1, Math.max(0, x))
  return k * k * (3 - 2 * k)
}
const hyp = (a: Vec3, b: Vec3 = [0, 0, 0]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

/** a first-time card slows the game to this for a moment */
const SLOW = 0.3
/** the keys that move Tardi: camera-relative, so `fwd` is into the screen */
export interface Move {
  fwd: number
  right: number
  up: number
}

/**
 * Matter 2, Into the atom, as one object: the forge rules, the follow camera, the cards and the clock. It runs from the
 * render loop (`update`, then the scene draws), so React never sees a frame. Overlays read the few stores below.
 * With `?debug`, `window.__m2` is this object: `forge` is the rules and `bot` plays them (`bot.forgeNeon()`).
 */
export class Matter2Game {
  readonly forge = new Forge()
  readonly bot = new Bot(this.forge)
  readonly follow: Follow
  /** what the camera is asked to frame this frame: the nucleus when near it, a destination to face */
  readonly frame: Frame = { focus: [0, 0, 0], w: 0, aim: null }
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
  /** the goal line, the first-run hint, and where the soft pointer aims */
  readonly goal: Store<GoalView> = createStore<GoalView>({ text: '' })
  readonly hintView: Store<HintView | null> = createStore<HintView | null>(null)
  readonly hints: Hints
  aimTarget: { pos: Vec3; label: string } | null = null
  /** the virtual joystick, and the up and down buttons of a touch screen */
  readonly stick: Stick = { active: false, ox: 0, oy: 0, kx: 0, ky: 0, x: 0, y: 0 }
  readonly pad = { up: false, down: false }
  /** every element-change moment shown, in order, for scripted checks */
  readonly momentLog: MomentView[] = []
  /** every sound of the mission: the cues, the swim and the hum, the music */
  readonly audio: Matter2Audio
  readonly stats: Stats = { dpr: 1, small: false, objects: 0, calls: 0, shaderErrors: 0 }
  readonly touch = typeof matchMedia === 'function' && matchMedia('(pointer:coarse)').matches

  /** where world points land on screen; the scene fills this in */
  project: Projector = () => null
  /** the ray through a screen point, and a world point in camera space; the scene fills these in */
  cast: Caster = () => null
  toCamera: (p: Vec3) => Vec3 = () => [0, 0, -1]
  /** the view's size and the tangent of half its vertical field of view, for the pointer */
  readonly view = { w: 1, h: 1, tanH: 0.36 }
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
  /** how far Tardi has flown this run, game units */
  private travel = 0
  private lastAt: Vec3 = [...TARDI_START]
  private goalKey = ''
  private hintKey = ''

  constructor({ small, reduced, save, kit }: GameOptions) {
    this.audio = new Matter2Audio(kit ?? sharedKit)
    this.small = small
    this.reduced = reduced
    this.saved = save ?? realSave
    // the first run plays the full intro; after that a 3 s version; reduced motion always gets the short one
    this.drive = { intro: new Intro(introMode({ seen: this.saved.hasSeen(INTRO_SEEN), reduced })), finale: new Finale() }
    this.stats.small = small
    // the view starts facing the nucleus from where Tardi begins, a little above level
    this.follow = new Follow({ yaw: START_VIEW.yaw, pitch: START_VIEW.pitch })
    this.hints = new Hints(this.saved)
    this.toasts = new Toasts(() => this.rclock)
    this.forge.on((e) => this.onEvent(e))
    // the one card slot: a soft sound as a card opens and as it closes
    let cardKey = ''
    this.cards.current.subscribe(() => {
      const c = this.cards.current.get(), key = c ? (c.type === 'bounce' ? 'b' + c.kind : c.type === 'moment' ? 'm' + c.moment.z : 'finale') : ''
      if (key === cardKey) return
      const was = cardKey
      cardKey = key
      if (key) this.audio.card(true)
      else if (was) this.audio.card(false)
    })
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
    this.travel = 0
    this.lastAt = [...TARDI_START]
    this.follow.yaw = START_VIEW.yaw
    this.follow.pitch = START_VIEW.pitch
    this.follow.snap()
    this.hints.reset()
    this.releaseKeys()
    this.drive.finale.reset()
    this.toasts.hold(false)
    this.audio.reset()
    // a restart goes straight to the atom: no zoom
    this.drive.intro = new Intro('none')
    this.forge.reset()
    this.refreshHud(true)
    this.introDone()
    this.syncIntro()
  }

  /** First half of a frame, before the scene draws: the keys and the rules (the scene moves the camera). */
  update(rdt: number) {
    this.rclock += rdt
    const intro = this.drive.intro
    if (!intro.done) {
      // the dive and the fall: the forge waits; the burst into the cloud has its whoosh
      intro.update(rdt)
      this.audio.intro({ mode: intro.mode, phase: intro.phase, pv: intro.pv, card: intro.card ? intro.card.index : null })
      this.audio.frame({ speed: 0, curled: false, distance: 99, glow: 0, intro: true })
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

    // the keys and the stick push Tardi along the view: W is where it looks, D to its right, Space up, Shift down
    const k = this.keys, s = this.stick
    const fwd = clamp1(k.fwd + s.y), right = clamp1(k.right + s.x), up = clamp1(k.up + (this.pad.up ? 1 : 0) - (this.pad.down ? 1 : 0))
    const H = this.follow.forward(), R = this.follow.right()
    this.forge.move = [H[0] * fwd + R[0] * right, H[1] * fwd + up, H[2] * fwd + R[2] * right]
    this.forge.step(rdt * this.ts)
    const at = this.forge.tardi.pos
    this.travel += hyp(at, this.lastAt)
    this.lastAt = [at[0], at[1], at[2]]
    this.stepGuide(rdt)
    this.stepFinale(rdt)
    const v = this.forge.tardi.vel
    this.audio.frame({ speed: Math.hypot(v[0], v[1], v[2]), curled: this.forge.tardi.setting === 'tun', distance: hyp(at), glow: this.drive.finale.glow, intro: false })
    this.refreshHud(false)
  }

  /** the goal line, the soft pointer, the first-run hints, and what the camera should frame */
  private stepGuide(rdt: number) {
    const f = this.forge, t = f.tardi, fin = this.drive.finale
    const goal = goalFor(f, fin.state)
    this.aimTarget = pointerTarget(f, goal, fin.exit)
    if (goal.text !== this.goalKey) {
      this.goalKey = goal.text
      this.goal.set({ text: goal.text })
      if (goal.text) this.audio.goal()
    }
    // hints: what the atom wants, how far the nearest of it is, and what Tardi holds
    const want = f.won ? null : goal.point?.type === 'particle' && !t.carry ? goal.point.kind : null
    this.hints.update({ dt: rdt, travel: this.travel, want, wantDistance: want && this.aimTarget ? hyp(this.aimTarget.pos, t.pos) : null, setting: t.setting, carry: t.carry?.kind ?? null })
    const id = this.hints.current
    const hk = id ?? ''
    if (hk !== this.hintKey) {
      this.hintKey = hk
      if (id) this.audio.hint()
      this.hintView.set(id ? { id, step: HINT_IDS.indexOf(id) + 1, text: withKeys(HINT_TEXT[id][this.touch ? 1 : 0], this.touch) } : null)
    }
    // the camera: near the nucleus it takes it in; carrying something near where it goes (or flying to a place) it turns to face it
    const fr = this.frame, r = hyp(t.pos)
    fr.w = f.won ? 0 : 1 - smooth01((r - 3.2) / 5.8)
    fr.aim = null
    const to = this.aimTarget
    if (!f.won && t.carry && to && hyp(to.pos, t.pos) < 7) {
      // an electron already inside its orbital has nothing to face; neither does a nucleon inside the nucleus
      const inside = goal.point?.type === 'orbital' ? orbitalScore(goal.point.id, t.pos) <= 1 : r <= FORGE.NUC_ZONE
      if (!inside) fr.aim = to.pos
    } else if (!f.won && t.fly && t.fly.target.type !== 'point') fr.aim = t.fly.pos
  }

  /** The neon glow, the exit, and the end of the mission when Tardi goes through. */
  private stepFinale(rdt: number) {
    const fin = this.drive.finale
    const ev = fin.update(rdt, this.forge.tardi.pos)
    if (ev === 'card') this.cards.show({ type: 'finale' })
    else if (ev === 'open') {
      this.say(EXIT_OPEN, 12000)
      this.audio.exitOpen()
    } else if (ev === 'done') this.finish()
  }

  /** Tardi went through the exit: save the stars, queue the reward for the planet view, show the win card. */
  private finish() {
    const f = this.forge
    this.reward = rewardFor('matter-2', this.saved.bestStars('matter-2'), f.stars)
    this.saved.recordFinish('matter-2', f.stars)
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
    return { mode: i.mode, phase: i.phase, card: i.card ? i.card.index : null, skippable: i.mode === 'full' && i.phase !== 'done' }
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
    else flyTo(this.forge, pickAt(this.forge, this.project, sx, sy, undefined, this.cast))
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
    if (this.forge.tardi.carry) this.audio.release()
    this.forge.release()
  }
  releaseKeys() {
    this.keys.fwd = this.keys.right = this.keys.up = 0
    this.stickEnd()
    this.pad.up = this.pad.down = false
  }

  /** the left thumb went down at (x, y): the stick's middle is there */
  stickStart(x: number, y: number) {
    Object.assign(this.stick, { active: true, ox: x, oy: y, kx: x, ky: y, x: 0, y: 0 })
  }
  /** the thumb moved to (x, y): the push is how far it is from where it began, as a share of the stick's reach, with a small dead zone */
  stickMove(x: number, y: number) {
    const s = this.stick
    if (!s.active) return
    const dx = x - s.ox, dy = y - s.oy, d = Math.hypot(dx, dy), k = d > STICK_R ? STICK_R / d : 1
    s.kx = s.ox + dx * k
    s.ky = s.oy + dy * k
    const m = Math.min(1, d / STICK_R)
    const push = m < STICK_DEAD ? 0 : (m - STICK_DEAD) / (1 - STICK_DEAD)
    s.x = d > 0 ? (dx / d) * push : 0
    // up on the screen is forward
    s.y = d > 0 ? (-dy / d) * push : 0
  }
  stickEnd() {
    Object.assign(this.stick, { active: false, x: 0, y: 0 })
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
    this.audio.forge(e)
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
    // every new element has its chime; the ones with a card are full, the rest soft
    this.audio.protons(z)
    this.audio.element(z, kind === 'card' ? 'card' : 'chip')
    if (!kind) return
    const after = { protons: this.forge.protons, neutrons: this.forge.neutrons }
    const m = momentFor(nucleusBefore(after, this.lastPlaced), after)
    this.momentLog.push(m)
    if (kind === 'card') {
      this.slowT = 2
      this.cards.show({ type: 'moment', moment: m })
    } else {
      this.showChip(m.chip)
    }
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
    clearTimeout(this.chipTimer)
    this.toasts.dispose()
    this.frameCbs.clear()
  }
}

