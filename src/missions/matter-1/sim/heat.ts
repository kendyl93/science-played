import { clamp } from '../../../look'
import { LAT_BOIL, LAT_MELT, RATE, TB, TM, TMAX, TMIN } from './argon'
import type { Sim } from './state'

/** -1..1: heaters on minus coolers on. The lockout means it is never a mix, but the sum is the rule. */
export function heaterPower(s: Sim) {
  const { burner, plate, freezer, master } = s.L
  const h = (burner.on ? 1 : 0) + (plate.on ? 1 : 0) - (freezer.on ? 1 : 0) - (master.on ? 1 : 0)
  return clamp(h, -1, 1)
}

/**
 * Advance temperature and phase progress. The temperature climbs by a factor per second; while a phase
 * change is under way it holds at the transition (83.8 K, 87.3 K) and the latent heat moves the progress instead.
 */
export function heat(s: Sim, dt: number) {
  const h = heaterPower(s)
  if (!h) return
  const g = Math.exp(h * RATE * dt)
  if (h > 0) {
    if (s.T < TM) s.T = Math.min(TM, s.T * g)
    else if (s.melt < 1) s.melt = Math.min(1, s.melt + h * LAT_MELT * dt)
    else if (s.T < TB) s.T = Math.min(TB, s.T * g)
    else if (s.boil < 1) s.boil = Math.min(1, s.boil + h * LAT_BOIL * dt)
    else s.T = Math.min(TMAX, s.T * g)
  } else {
    if (s.T > TB) s.T = Math.max(TB, s.T * g)
    else if (s.boil > 0) s.boil = Math.max(0, s.boil + h * LAT_BOIL * dt)
    else if (s.T > TM) s.T = Math.max(TM, s.T * g)
    else if (s.melt > 0) s.melt = Math.max(0, s.melt + h * LAT_MELT * dt)
    else s.T = Math.max(TMIN, s.T * g)
  }
}

/** the hot plate drives a rising column only once the argon is gas and still heating */
export const updraftOn = (s: Sim) => s.L.plate.on && s.boil >= 1 && heaterPower(s) > 0

export const gasSpeed = (s: Sim) => 3 * Math.pow(Math.max(s.T, TB) / TB, 0.22)
