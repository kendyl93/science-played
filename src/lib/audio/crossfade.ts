/**
 * The maths of a looped, crossfaded sound, apart from any audio: when the next copy starts and how loud each copy is.
 * `<audio>` and `loop = true` leave a small gap at the seam of a compressed file, so a loop plays two copies and fades one
 * into the other over the last `fade` seconds. Equal-power curves keep the level steady through the fade.
 */

/** the gain of the copy that is fading out (`out`) and the one fading in (`inn`), `k` from 0 (start) to 1 (done) */
export function equalPower(k: number): { out: number; inn: number } {
  const x = Math.min(1, Math.max(0, k)) * Math.PI / 2
  return { out: Math.cos(x), inn: Math.sin(x) }
}

/** a fade as an array for `setValueCurveAtTime`: `n` points from 0 up to 1 (`dir` 'in') or from 1 down to 0 ('out'), scaled by `peak` */
export function fadeCurve(n: number, dir: 'in' | 'out', peak = 1): Float32Array {
  const c = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const e = equalPower(i / (n - 1))
    c[i] = (dir === 'in' ? e.inn : e.out) * peak
  }
  return c
}

/** where in a track of `duration` the next copy starts: `fade` seconds before the end */
export const crossStart = (duration: number, fade: number) => Math.max(0, duration - fade)

/** the second (from the first copy's start) at which copy number `k` (0, 1, 2, …) starts; each overlaps the one before by `fade` */
export const copyStart = (k: number, duration: number, fade: number) => k * Math.max(0.001, duration - fade)

/**
 * Which copy of a streamed track is playing, and whether a crossfade is under way. The caller feeds it the playing copy's
 * position each tick (`tick(position, now)`); it says when to start the other copy, and how loud each is while they overlap.
 */
export class CrossfadeLoop {
  /** which of the two copies (0 or 1) is the main one */
  main: 0 | 1 = 0
  private crossing = false
  private since = 0

  constructor(
    /** track length in seconds; unknown (0 or NaN) until the metadata has loaded */
    public duration: number,
    public readonly fade: number,
  ) {}

  get fading() {
    return this.crossing
  }

  /**
   * One tick. `position` is where the main copy is, `now` is any steadily rising clock in seconds. Returns what to do:
   * `start` the other copy from 0 (the crossfade begins), the two gains while crossing, and `swapped` when it is done
   * (the other copy is now the main one).
   */
  tick(position: number, now: number): { start: boolean; main: number; other: number; swapped: boolean } {
    const d = this.duration
    if (!this.crossing) {
      if (d > this.fade * 2 && position >= crossStart(d, this.fade)) {
        this.crossing = true
        this.since = now
        return { start: true, main: 1, other: 0, swapped: false }
      }
      return { start: false, main: 1, other: 0, swapped: false }
    }
    const k = (now - this.since) / this.fade
    if (k >= 1) {
      this.crossing = false
      this.main = this.main === 0 ? 1 : 0
      return { start: false, main: 1, other: 0, swapped: true }
    }
    const e = equalPower(k)
    return { start: false, main: e.out, other: e.inn, swapped: false }
  }
}
