import type { AtmosphereTheme } from '../../look'
import { lin } from '../../look'

// The book's state colours, as HDR so they bloom: solid green, liquid yellow, gas red, plasma pink.
export const SC = [lin(0.16, 1.5, 0.42), lin(1.8, 0.98, 0.04), lin(1.9, 0.2, 0.14), lin(1.8, 0.26, 1.15)]
/** the mood colour the world eases toward, by the state the argon is in */
export const TINT = { cold: lin(0.3, 0.9, 1.6), solid: SC[0], liquid: SC[1], gas: SC[2], plasma: SC[3] }

/** Matter 1: dark navy and teal, like a seabed. */
export const THEME: AtmosphereTheme = {
  fogColor: lin(0.0025, 0.017, 0.028),
  fogDensity: 0.016,
  sky: { top: lin(0.0015, 0.006, 0.018), mid: lin(0.003, 0.022, 0.034), bottom: lin(0.001, 0.006, 0.01), glow: lin(0.012, 0.07, 0.085) },
  hemisphere: { sky: lin(0.08, 0.3, 0.38), ground: lin(0.005, 0.01, 0.015), intensity: 0.42 },
  sun: { color: lin(0.55, 0.9, 1.0), intensity: 2.2, position: [-12, 30, 14] },
}
