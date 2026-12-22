/** One bar of the scale ruler: how long it is on screen, and what it stands for. */
export interface ScaleBar {
  /** the real length the bar stands for, metres */
  meters: number
  /** its length on screen, CSS pixels */
  px: number
  /** "1 mm", "0.2 nm", "50 pm" */
  label: string
}

/** The real length as a person reads it: metres down to femtometres, with nm for anything down to 0.1 nm and pm below. */
export function formatMeters(m: number): string {
  const num = (v: number) => String(Math.round(v * 1000) / 1000)
  if (m >= 1) return `${num(m)} m`
  if (m >= 1e-3) return `${num(m / 1e-3)} mm`
  if (m >= 1e-6) return `${num(m / 1e-6)} µm`
  if (m >= 1e-10 * 0.999) return `${num(m / 1e-9)} nm`
  if (m >= 1e-12) return `${num(m / 1e-12)} pm`
  return `${num(m / 1e-15)} fm`
}

/**
 * A scale bar for a view whose short side (`viewPx` pixels) shows `viewMeters`. The bar stands for a round length
 * (1, 2 or 5 times a power of ten) that comes out between `maxPx / 2.5` and `maxPx` wide, so the label changes in steps while
 * the zoom runs smoothly.
 */
export function scaleBar(viewMeters: number, viewPx: number, maxPx = 180): ScaleBar {
  const perPx = viewMeters / Math.max(1, viewPx)
  // the largest round length that is no wider than maxPx
  const cap = perPx * maxPx
  const exp = Math.floor(Math.log10(cap))
  let meters = 0
  for (const d of [5, 2, 1]) {
    const m = d * Math.pow(10, exp)
    if (m <= cap * 1.0000001) {
      meters = m
      break
    }
  }
  if (!meters) meters = Math.pow(10, exp - 1) * 5
  // the round lengths are at most 2.5 times apart, so the bar is never narrower than maxPx / 2.5 (72 px by default)
  return { meters, px: meters / perPx, label: formatMeters(meters) }
}

/** the units the counter reads in, largest first */
const UNITS: readonly [number, string][] = [[1, 'm'], [1e-3, 'mm'], [1e-6, 'µm'], [1e-9, 'nm'], [1e-12, 'pm']]

/**
 * The counter of the dive: the width of the view as a number and a unit, with three figures that run as the dive goes in
 * ("812 µm", "64.2 nm", "162 pm"). Below a picometre it keeps reading in pm.
 */
export function counterText(meters: number): { num: string; unit: string } {
  const [scale, unit] = UNITS.find(([s]) => meters >= s * 0.9995) ?? UNITS[UNITS.length - 1]
  const v = meters / scale
  return { num: v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2), unit }
}

/** the powers of ten the counter's ruler marks: log10 of the metres, and what they are called */
export const DECADES: readonly { log: number; label: string }[] = [
  { log: -3, label: '1 mm' },
  { log: -6, label: '1 µm' },
  { log: -9, label: '1 nm' },
  { log: -10, label: '100 pm' },
]
/** where on the ruler (0 at 1 mm, 1 at 100 pm) a view of this many metres sits */
export const rulerAt = (meters: number) => Math.min(1, Math.max(0, (-3 - Math.log10(meters)) / 7))
