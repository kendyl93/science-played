import { sound as shared, type SoundKit } from '../../lib/audio'
import { FORGE, type ForgeEvent, type Setting } from './sim/forge'
import { cuesForForge, elementCues, humLevel, introCues, swimLevel, type Cue, type IntroLook } from './soundMap'

/** what the audio reads from the game each frame */
export interface FrameState {
  /** Tardi's speed, game units per second */
  speed: number
  curled: boolean
  /** Tardi's distance from the nucleus */
  distance: number
  /** the neon glow, 0 to 1 */
  glow: number
  /** the intro is on: the swim and the hum stay out of it */
  intro: boolean
}

/**
 * Everything Matter 2 plays. The game tells it what happened (a rules event, an element, a card, a dive frame) and it
 * picks the recorded cue for it (`soundMap.ts`) and plays it through the shared kit; each frame it sets the swim and the
 * hum. It owns the music: Penumbra while the mission is open, a crossfade into Unraveling when neon is made.
 */
export class Matter2Audio {
  private swim: ReturnType<SoundKit['ambient']> | null = null
  private hum: ReturnType<SoundKit['ambient']> | null = null
  private prevSetting: Setting = 'off'
  private prevIntro: IntroLook | null = null
  private neon = false

  constructor(readonly kit: SoundKit = shared) {}

  /** the mission opened: fetch its files, start the music (at the first tap if there has not been one) and the loops */
  start() {
    this.kit.want('matter2')
    this.kit.music.play('penumbra')
    this.swim ??= this.kit.ambient('swim')
    this.hum ??= this.kit.ambient('hum')
  }

  /** the mission closed */
  stop() {
    this.kit.music.stop()
    this.swim?.stop()
    this.hum?.stop()
    this.swim = this.hum = null
    this.neon = false
  }

  /** a restart: back to Penumbra if neon had brought in Unraveling, and the dive's first frame counts as new */
  reset() {
    this.prevSetting = 'off'
    this.prevIntro = null
    if (this.neon) this.kit.music.crossfadeTo('penumbra')
    this.neon = false
  }

  private play(cues: Cue[]) {
    for (const c of cues) this.kit.play(c.id, { gain: c.gain, rate: c.rate, delay: c.delay })
  }

  /** a rules event (the game calls this for every one) */
  forge(e: ForgeEvent) {
    this.play(cuesForForge(e, this.prevSetting))
    if (e.type === 'setting') this.prevSetting = e.setting
    if (e.type === 'win' && !this.neon) {
      // neon is made: the swell, and the music swells into Unraveling
      this.neon = true
      this.kit.music.crossfadeTo('unraveling')
    }
    if (e.type === 'reset') this.prevSetting = 'off'
  }

  /** the protons changed the element and the game showed a card (He, C, Ne) or a chip (Be, O) */
  element(z: number, kind: 'card' | 'chip') {
    this.play(elementCues(z, kind))
  }

  /** the proton count, so Unraveling can be fetched ahead of the finale (from oxygen on) */
  protons(z: number) {
    if (z >= 8) this.kit.music.prime('unraveling')
  }

  /** a card opened or closed (the one slot) */
  card(open: boolean) {
    this.kit.play(open ? 'cardOpen' : 'cardClose')
  }

  /** the goal line or a first-run hint changed */
  goal() {
    this.kit.play('goal')
  }
  hint() {
    this.kit.play('hint')
  }

  /** Tardi let go of what it carried */
  release() {
    this.kit.play('release')
  }

  /** the exit began to open */
  exitOpen() {
    this.kit.play('exitOpen')
  }

  /** the dive, once a frame */
  intro(next: IntroLook) {
    this.play(introCues(this.prevIntro, next))
    this.prevIntro = next
  }

  /** the swim and the hum, once a frame */
  frame(s: FrameState) {
    this.swim?.set(s.intro ? 0 : swimLevel(s.speed, FORGE.MOVE_SPEED, s.curled))
    this.hum?.set(s.intro ? 0 : humLevel(s.distance, s.glow))
  }
}
