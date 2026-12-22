import { createStore, type Store } from '../../../lib/store'
import { TB, TM } from './argon'
import type { Host } from './host'
import type { Sim } from './state'

export type StateKey = 'solid' | 'liquid' | 'gas' | 'plasma'
export type MomentId = 'melting' | 'freezing' | 'boiling' | 'condensing' | 'ionizing' | 'plasma' | 'recombining'

interface MomentDef {
  title: string
  from: StateKey
  to: StateKey
  /** the real temperature the change happens at */
  T: (s: Sim) => number
  /** the change happens over a range, so the card shows "≈" */
  approx?: boolean
  why: string
}

/** Each card: the real temperature, a before → after model, and one sentence on why. */
export const MOMENTS: Record<MomentId, MomentDef> = {
  melting: { title: 'Melting', from: 'solid', to: 'liquid', T: () => TM,
    why: 'The temperature stops rising while it melts: the heat goes into breaking the crystal apart. Only when the whole crystal has melted does it warm up again.' },
  freezing: { title: 'Freezing', from: 'liquid', to: 'solid', T: () => TM,
    why: 'The temperature holds at 83.8 K while it freezes: atoms lock into a crystal and give that heat back. The solid keeps the shape the liquid had.' },
  boiling: { title: 'Boiling', from: 'liquid', to: 'gas', T: () => TB,
    why: 'The temperature stops rising while it boils: the heat goes into pulling atoms free of each other. That takes 5.4 times the heat of melting, so it lasts longer.' },
  condensing: { title: 'Condensing', from: 'gas', to: 'liquid', T: () => TB,
    why: 'The temperature holds at 87.3 K while it condenses: slow gas atoms stick together again and give back the heat that boiled them.' },
  ionizing: { title: 'Plasma forming', from: 'gas', to: 'plasma', T: (s) => s.T, approx: true,
    why: 'Atoms now collide hard enough to knock electrons off (argon needs 15.76 eV each). About 1% are ionized here, and the share climbs fast as it heats.' },
  plasma: { title: 'Plasma: half ionized', from: 'gas', to: 'plasma', T: (s) => s.T, approx: true,
    why: 'About half the atoms have lost an electron. Free electrons and ions carry current, so the plasma conducts electricity and powers the exit door.' },
  recombining: { title: 'Recombining', from: 'plasma', to: 'gas', T: (s) => s.T, approx: true,
    why: 'As it cools, electrons fall back onto ions and the atoms turn neutral again. Below about 10,000 K, fewer than 1 in 200 argon atoms stays ionized.' },
}

/** Each moment is a threshold on the sim's own state, with hysteresis: it fires once going up at `hi` and again going down at `lo`. */
const GATES: { v: (s: Sim, x: number) => number; hi: number; lo: number; up: MomentId; down: MomentId | null }[] = [
  { v: (s) => s.melt, hi: 0.6, lo: 0.4, up: 'melting', down: 'freezing' },
  { v: (s) => s.boil, hi: 0.6, lo: 0.4, up: 'boiling', down: 'condensing' },
  { v: (_s, x) => x, hi: 0.01, lo: 0.004, up: 'ionizing', down: 'recombining' },
  { v: (_s, x) => x, hi: 0.5, lo: 0.4, up: 'plasma', down: null },
]

/** how slow the game runs while a card is fresh, how long it holds, how long the card stays, the least it shows before another may replace it, the chip's life */
export const SLOW = 0.3
const SLOW_HOLD = 2
export const CARD_S = 5
const MIN_SHOW = 3
const CHIP_S = 2.2

export interface MomentView {
  id: MomentId
  title: string
  /** the temperature shown, K */
  T: number
  approx: boolean
  from: StateKey
  to: StateKey
  why: string
}

export interface ChipView {
  title: string
  T: number
  approx: boolean
  from: StateKey
  to: StateKey
}

/**
 * State-change moments. When the argon crosses a threshold the game slows down and a card appears:
 * the real temperature, a before → after model, one sentence on why. The first time in a run shows
 * the full card; repeats show a small chip. A queue holds at most two waiting cards.
 */
export class Moments {
  /** the card on screen, or null */
  readonly current: Store<MomentView | null> = createStore<MomentView | null>(null)
  /** the chip on screen, or null */
  readonly chip: Store<ChipView | null> = createStore<ChipView | null>(null)
  /** seconds the current card has been up */
  age = 0
  /** seconds of slow motion left */
  slowT = 0
  readonly log: { t: number; id: MomentId; T: number; first: boolean }[] = []

  private gateOn = new Uint8Array(GATES.length)
  private seen: Partial<Record<MomentId, boolean>> = {}
  private queue: [MomentId, number][] = []
  private chipT = 0

  constructor(
    private readonly sim: Sim,
    private readonly host: Host,
    private readonly clock: () => number,
  ) {}

  reset() {
    this.gateOn.fill(0)
    this.seen = {}
    this.queue = []
    this.close()
    this.chipT = 0
    this.chip.set(null)
  }

  /** every frame: check the thresholds, age the card, show the next queued card, age the chip */
  update(x: number, rdt: number) {
    const s = this.sim
    if (!s.won)
      GATES.forEach((gt, i) => {
        const v = gt.v(s, x)
        if (!this.gateOn[i] && v >= gt.hi) {
          this.gateOn[i] = 1
          this.fire(gt.up)
        } else if (this.gateOn[i] && v <= gt.lo) {
          this.gateOn[i] = 0
          if (gt.down) this.fire(gt.down)
        }
      })
    if (this.current.get()) {
      this.age += rdt
      if (this.age >= CARD_S || s.won) this.close()
      else if (this.queue.length && this.age >= MIN_SHOW) this.show(this.queue.shift()!)
    } else if (this.queue.length) this.show(this.queue.shift()!)
    if (this.chipT > 0 && (this.chipT -= rdt) <= 0) this.chip.set(null)
  }

  private fire(id: MomentId) {
    const first = !this.seen[id]
    this.seen[id] = true
    this.log.push({ t: this.clock(), id, T: this.sim.T, first })
    if (!first) return this.showChip(id)
    if (this.current.get() && this.age < MIN_SHOW) {
      this.queue.push([id, this.sim.T])
      if (this.queue.length > 2) this.queue.shift()
    } else this.show([id, this.sim.T])
  }

  private show([id, Tfire]: [MomentId, number]) {
    const m = MOMENTS[id]
    this.age = 0
    this.slowT = SLOW_HOLD
    this.host.emit({ type: 'moment', id })
    this.chip.set(null)
    this.chipT = 0
    this.current.set({ id, title: m.title, T: m.approx ? Tfire : m.T(this.sim), approx: !!m.approx, from: m.from, to: m.to, why: m.why })
  }

  close() {
    this.current.set(null)
    this.slowT = 0
    this.host.holdToast(false)
  }

  /** any key or tap closes the card, once it has been up a moment */
  dismiss() {
    if (this.current.get() && this.age > 0.35) this.close()
  }

  private showChip(id: MomentId) {
    const m = MOMENTS[id]
    this.chip.set({ title: m.title, T: m.T(this.sim), approx: !!m.approx, from: m.from, to: m.to })
    this.chipT = CHIP_S
    this.host.emit({ type: 'chip', id })
  }
}
