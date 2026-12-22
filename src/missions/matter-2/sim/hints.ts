import type { Kind, Setting } from './forge'

/** The four first-run hints: fly, flip the charge to catch, bring it to the nucleus, drop an electron into an orbital. */
export type HintId = 'fly' | 'charge' | 'nucleus' | 'orbital'
export const HINT_IDS: readonly HintId[] = ['fly', 'charge', 'nucleus', 'orbital']
/** the key the save keeps for "this hint has been seen" (cleared by Reset progress, like the intro's) */
export const hintKey = (id: HintId) => `matter-2:hint:${id}`

/** a hint that nobody has finished or closed goes by itself after this long (seconds) */
export const HINT_LIFE = 30
/** Tardi has to have flown this far (game units) before the "fly" hint counts as done */
export const MOVED_FAR = 2.5

/** What the hints look at, each frame: plain facts about the run. */
export interface HintInput {
  dt: number
  /** how far Tardi has flown since the run began, in game units */
  travel: number
  /** what the atom wants next, and how far the nearest free one is from Tardi (null when none is free) */
  want: Kind | null
  wantDistance: number | null
  setting: Setting
  carry: Kind | null
}

/** does this setting pull a particle of this kind (a neutron is caught by a touch; a proton or alpha needs –; an electron needs +) */
export const pulls = (setting: Setting, kind: Kind) => (kind === 'e' ? setting === 'plus' : kind === 'n' ? true : setting === 'minus')

/** the pull's hint shows once a particle that needs the charge is this close (game units): near enough to be worth catching */
export const NEAR_CHARGE = 9

/**
 * The first-run hints, one at a time, each when the player reaches its step: "fly" at the start, "charge" when the next particle
 * needs the charge and is near, "nucleus" once something is carried that belongs in the nucleus, "orbital" once an electron is.
 * A hint is done when its step is (flown, charged, delivered), or after `HINT_LIFE` seconds; then it is remembered in the save and
 * never comes back (until Reset progress). Plain numbers: the game feeds it each frame, the overlay shows `current`.
 */
export class Hints {
  current: HintId | null = null
  /** how long the current one has been up */
  age = 0
  /** hints finished or closed this session, in order, for tests */
  readonly done: HintId[] = []
  private readonly seen = new Set<HintId>()

  constructor(private readonly save: { hasSeen(key: string): boolean; markSeen(key: string): void }) {
    for (const id of HINT_IDS) if (save.hasSeen(hintKey(id))) this.seen.add(id)
  }

  /** every hint has been seen: nothing left to show */
  get finished() {
    return HINT_IDS.every((id) => this.seen.has(id))
  }

  update(i: HintInput) {
    if (this.current) {
      this.age += i.dt
      if (this.complete(this.current, i) || this.age >= HINT_LIFE) this.close()
    }
    if (!this.current) {
      const next = HINT_IDS.find((id) => !this.seen.has(id) && this.due(id, i))
      if (next) {
        this.current = next
        this.age = 0
      }
    }
  }

  /** the player closed it ("Got it"): it counts as seen */
  dismiss() {
    this.close()
  }

  /** a restart: the one on show goes (it is not counted as seen), the others are as they were */
  reset() {
    this.current = null
    this.age = 0
  }

  private close() {
    const id = this.current
    if (!id) return
    this.current = null
    this.seen.add(id)
    this.done.push(id)
    this.save.markSeen(hintKey(id))
  }

  private due(id: HintId, i: HintInput): boolean {
    switch (id) {
      case 'fly':
        return true
      case 'charge':
        return !i.carry && i.want !== null && i.want !== 'n' && i.wantDistance !== null && i.wantDistance < NEAR_CHARGE && !pulls(i.setting, i.want)
      case 'nucleus':
        return i.carry !== null && i.carry !== 'e'
      case 'orbital':
        return i.carry === 'e'
    }
  }

  private complete(id: HintId, i: HintInput): boolean {
    switch (id) {
      case 'fly':
        return i.travel >= MOVED_FAR
      case 'charge':
        return i.carry !== null || (i.want !== null && pulls(i.setting, i.want))
      case 'nucleus':
        return i.carry === null || i.carry === 'e'
      case 'orbital':
        return i.carry !== 'e'
    }
  }
}
