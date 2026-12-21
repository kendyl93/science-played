/**
 * The hero's walk along the path: a position `s` (arc length) that eases toward a target, speeding up and slowing
 * down so the walk does not look like a slide. Pure, so it is unit tested; the scene turns `s` into a place.
 */
export const WALK_SPEED = 5.4
export const WALK_ACCEL = 9

export class Walker {
  /** arc length position */
  s: number
  /** signed speed along the path (negative walks back) */
  v = 0
  private target: number | null = null

  constructor(s: number) {
    this.s = s
  }

  get walking() {
    return this.target !== null
  }

  /** the arc length being walked to, or null when standing */
  get goal() {
    return this.target
  }

  walkTo(s: number) {
    this.target = s
  }

  /** put the hero somewhere without a walk */
  stand(s: number) {
    this.s = s
    this.v = 0
    this.target = null
  }

  /** Advance by `dt` seconds. Returns true on the frame the hero arrives. */
  update(dt: number): boolean {
    if (this.target === null) return false
    const rem = this.target - this.s
    const dir = Math.sign(rem) || 1
    // brake so that the speed reaches zero exactly at the goal
    const want = dir * Math.min(WALK_SPEED, Math.sqrt(2 * WALK_ACCEL * Math.abs(rem)) + 0.4)
    const dv = want - this.v
    const maxDv = WALK_ACCEL * dt
    this.v += Math.max(-maxDv, Math.min(maxDv, dv))
    const next = this.s + this.v * dt
    // arrived: close enough and slow, or stepped over the goal
    if (Math.abs(rem) < 0.03 || (rem > 0 ? next >= this.target : next <= this.target) || (Math.abs(rem) < 0.25 && Math.abs(this.v) < 0.35)) {
      this.s = this.target
      this.v = 0
      this.target = null
      return true
    }
    this.s = next
    return false
  }
}
