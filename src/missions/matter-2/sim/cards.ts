import { createStore, type Store } from '../../../lib/store'
import type { BounceKind } from './forge'
import type { MomentView } from './moments'

/** A bounce the first time it happens: what happened and why, in one sentence. */
export interface BounceCardView {
  type: 'bounce'
  kind: BounceKind
  title: string
  why: string
}
/** An element change (He, C, Ne): the real numbers, before and after, and one sentence. */
export interface MomentCardView {
  type: 'moment'
  moment: MomentView
}
/** Neon is complete: every orbital is full. */
export interface FinaleCardView {
  type: 'finale'
}
export type CardView = BounceCardView | MomentCardView | FinaleCardView

/** how long each kind of card stays (seconds) unless it is closed first */
export const CARD_LIFE: Record<CardView['type'], number> = { bounce: 12, moment: 11, finale: 16 }
/** a card stays at least this long before another one may replace it */
export const MIN_SHOW = 2.5
/** the least a card is up before a key or a tap may close it, so the press that caused it does not close it */
const MIN_CLOSE = 0.35

/**
 * The one card slot of the mission: bounce cards, element moments and the neon card all show here, one at a time.
 * A new card waits (the latest one only) while the one on screen is younger than `MIN_SHOW`, and replaces it after
 * that. Time is the caller's, in real seconds, so a script can drive it without a clock.
 */
export class Cards {
  readonly current: Store<CardView | null> = createStore<CardView | null>(null)
  /** seconds the current card has been up */
  age = 0
  /** every card that was shown, oldest first, for scripted checks */
  readonly log: CardView[] = []
  private waiting: CardView | null = null

  get life() {
    const c = this.current.get()
    return c ? CARD_LIFE[c.type] : 0
  }

  /** Show a card now, or soon if the current one is still fresh. Returns true when it showed at once. */
  show(card: CardView): boolean {
    if (this.current.get() && this.age < MIN_SHOW) {
      this.waiting = card
      return false
    }
    this.open(card)
    return true
  }

  private open(card: CardView) {
    this.age = 0
    this.waiting = null
    this.log.push(card)
    this.current.set(card)
  }

  update(rdt: number) {
    if (!this.current.get()) {
      if (this.waiting) this.open(this.waiting)
      return
    }
    this.age += rdt
    if (this.waiting && this.age >= MIN_SHOW) this.open(this.waiting)
    else if (this.age >= this.life) this.close()
  }

  /** a key, a tap or the button: closes the card once it has been up a moment */
  dismiss(): boolean {
    if (!this.current.get() || this.age < MIN_CLOSE) return false
    this.close()
    return true
  }

  close() {
    this.current.set(null)
    this.age = 0
  }

  /** close the card and forget the one that waits (the log stays) */
  clear() {
    this.close()
    this.waiting = null
  }

  reset() {
    this.clear()
    this.log.length = 0
  }
}
