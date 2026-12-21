import type { StateKey } from './sim/moments'

/** 83.8 → "83.8", 29316.4 → "29,316", with a true minus sign */
export const fmt = (v: number) => (Math.abs(v) < 1000 ? v.toFixed(1) : Math.round(v).toLocaleString('en-US')).replace('-', '−')

/** `approx` rounds to the nearest 100 and prefixes ≈ */
export const tempK = (t: number, approx: boolean) => (approx ? '≈ ' + (Math.round(t / 100) * 100).toLocaleString('en-US') + ' K' : fmt(t) + ' K')
export const tempC = (t: number, approx: boolean) => (approx ? '≈ ' + (Math.round((t - 273.15) / 100) * 100).toLocaleString('en-US') + ' °C' : fmt(t - 273.15) + ' °C')

/** the book's state colours, for pills and chips */
export const ST: Record<StateKey, [name: string, color: string]> = {
  solid: ['Solid', 'var(--solid)'],
  liquid: ['Liquid', 'var(--liquid)'],
  gas: ['Gas', 'var(--gas)'],
  plasma: ['Plasma', 'var(--plasma)'],
}
