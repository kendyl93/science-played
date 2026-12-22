import { sound as shared, type SoundKit } from '../../lib/audio'
import type { SoundEvent } from './sim/host'
import type { Sim } from './sim/state'
import { cuesFor, Feet, levelsFor, phaseWork, workCues, type Cue, type Levels } from './soundMap'

type Loop = ReturnType<SoundKit['ambient']>
const LOOPS = ['bubbles', 'steam', 'wind', 'crackle', 'swim'] as const satisfies readonly (keyof Levels)[]

/**
 * Everything Matter 1 plays, as recorded sound through the shared kit. The game tells it what happened (a rules event, a
 * card closing, a frame) and it picks the cues (`soundMap.ts`) and plays them; each frame it sets the levels of the steady
 * loops (bubbles, steam, rising air, plasma, swimming) and rolls the sparse sounds of a melt or a freeze. It owns the
 * music: "And Then We Rest", started at the first tap. The sim never knows any of it.
 */
export class Matter1Audio {
  private loops: Record<keyof Levels, Loop> | null = null
  private level: Levels = { bubbles: 0, steam: 0, wind: 0, crackle: 0, swim: 0 }
  private readonly feet = new Feet()

  constructor(
    readonly kit: SoundKit = shared,
    private readonly rng: () => number = Math.random,
  ) {}

  /** the mission opened: fetch its files, ask for the music (it starts at the first tap) and open the loops */
  start() {
    this.kit.want('matter1')
    this.kit.music.play('rest')
    this.loops ??= Object.fromEntries(LOOPS.map((id) => [id, this.kit.ambient(id)])) as Record<keyof Levels, Loop>
  }

  /** the mission closed */
  stop() {
    this.kit.music.stop()
    if (this.loops) for (const id of LOOPS) this.loops[id].stop()
    this.loops = null
    this.reset()
  }

  /** a restart: the loops fall silent and the feet start over */
  reset() {
    this.level = { bubbles: 0, steam: 0, wind: 0, crackle: 0, swim: 0 }
    this.feet.reset()
    if (this.loops) for (const id of LOOPS) this.loops[id].set(0)
  }

  private play(cues: Cue[]) {
    for (const c of cues) this.kit.play(c.id, { gain: c.gain, rate: c.rate, delay: c.delay })
  }

  /** a rules event (the game calls this for every one) */
  event(e: SoundEvent) {
    this.play(cuesFor(e))
  }

  /** the state-change card closed (a tap, a key or its time) */
  cardClosed() {
    this.kit.play('cardClose')
  }

  /** the Hint button */
  hint() {
    this.kit.play('hint')
  }

  /** the Restart button */
  button() {
    this.kit.play('button')
  }

  /** once a frame, after the game stepped: footfalls, the sounds of a melt or a freeze, and the loops' levels. `dt` is game seconds, `rdt` real, `x` the ionised share. */
  frame(s: Sim, dt: number, rdt: number, x: number) {
    this.play(this.feet.frame(s, dt))
    this.play(workCues(phaseWork(s), rdt, this.rng))
    const want = levelsFor(s, x)
    const k = Math.min(1, rdt * 3)
    for (const id of LOOPS) {
      this.level[id] += (want[id] - this.level[id]) * k
      this.loops?.[id].set(this.level[id] < 0.01 ? 0 : this.level[id])
    }
  }
}
