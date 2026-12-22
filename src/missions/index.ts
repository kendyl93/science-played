import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/**
 * The mission registry: mission id (`<chapter>-<number>`, as in `src/data/chapters.ts`) → the code that loads its screen.
 * `MissionScreen` looks a mission up here instead of naming it, and each mission loads as its own chunk the first
 * time it is opened. Adding a mission means adding one line below.
 */
export const MISSION_LOADERS: Record<string, () => Promise<{ default: ComponentType }>> = {
  'matter-1': () => import('./matter-1').then((m) => ({ default: m.Matter1 })),
  'matter-2': () => import('./matter-2').then((m) => ({ default: m.Matter2 })),
}

/** The lazy components, made once so React sees the same component on every render. */
export const MISSIONS: Record<string, LazyExoticComponent<ComponentType>> = Object.fromEntries(
  Object.entries(MISSION_LOADERS).map(([id, load]) => [id, lazy(load)]),
)

/** Start fetching a mission's code before it is opened (the planet view does this, so Play does not wait on the network). */
export function preloadMission(id: string) {
  void MISSION_LOADERS[id]?.()
}
