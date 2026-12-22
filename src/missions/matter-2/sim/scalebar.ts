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
