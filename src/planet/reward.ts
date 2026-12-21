import type { Stars } from '../lib/save'

/**
 * What a mission just earned, handed from the win card to the planet view once.
 * The planet view replays it (stars land one by one, the next lock breaks) and then forgets it, so a reload,
 * a browser back or a plain revisit shows the finished state without any animation.
 */
export interface Reward {
  /** the mission that was just finished */
  mission: string
  /** its best stars before this run (0 if never finished) */
  from: Stars
  /** its best stars now; always more than `from` */
  to: Stars
}

/** A finish is worth replaying only when it beat the best so far. */
export function rewardFor(mission: string, before: number, stars: number): Reward | null {
  const from = Math.max(0, Math.min(3, Math.round(before))) as Stars
  const to = Math.max(0, Math.min(3, Math.round(stars))) as Stars
  return to > from ? { mission, from, to } : null
}

let pending: Reward | null = null

export const reward = {
  /** call just before navigating to the planet view */
  queue(r: Reward | null) {
    pending = r
  },
  /** read without consuming (safe to call while rendering) */
  peek(): Reward | null {
    return pending
  },
  /** read and clear: the planet view calls this once it has started the animation */
  take(): Reward | null {
    const r = pending
    pending = null
    return r
  },
}
