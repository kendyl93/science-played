import { clamp } from '../../../look'

// Real argon: melts at 83.8 K, boils at 87.3 K, first ionization energy 15.76 eV.
export const TM = 83.8
export const TB = 87.3
export const TMIN = 20
export const TMAX = 40000
/** how fast the temperature rises per second while a heater is on (a factor, so it is log-like) */
export const RATE = 0.6
/** how long melting and boiling take: the latent heat, in game time. Boiling takes 5.45× the heat of melting. */
export const LAT_MELT = 0.5
export const LAT_BOIL = 0.5 / 5.45
/** number density of the argon in the box, per m³ (for the Saha equation) */
export const N_DENS = 2.45e25

/** Ionized fraction from the Saha equation, in thermal equilibrium. */
export function ionFrac(T: number) {
  if (T < 2000) return 0
  const kT = 8.617e-5 * T
  const S = (2.415e21 * Math.pow(T, 1.5) * 11 * Math.exp(-15.76 / kT)) / N_DENS
  return (-S + Math.sqrt(S * S + 4 * S)) / 2
}

function bisect(lo: number, hi: number, below: (T: number) => boolean): [number, number] {
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2
    below(m) ? (lo = m) : (hi = m)
  }
  return [lo, hi]
}
/** temperature where half the atoms are ionized */
export const T50 = (() => {
  const [lo, hi] = bisect(8000, 40000, (m) => ionFrac(m) < 0.5)
  return (lo + hi) / 2
})()
/** temperature where 1% are ionized */
export const T_ION1 = bisect(2000, 40000, (m) => ionFrac(m) < 0.01)[0]

// The thermometer is a log scale from 20 K to 40,000 K, like the physics (T grows by a factor per second).
const LT0 = Math.log10(TMIN)
const LT1 = Math.log10(TMAX)
/** 0..1 position of a temperature on the thermometer */
export const pT = (t: number) => clamp((Math.log10(t) - LT0) / (LT1 - LT0), 0, 1)
