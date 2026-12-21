import { findMission } from '../data/chapters'
import { createStore, useStore, type Store } from './store'

/** Bump the number when the saved shape changes; the old key is then ignored, not migrated. */
export const SAVE_KEY = 'science-played:v1'

export type Stars = 0 | 1 | 2 | 3

/** What is written to storage. Only best stars are saved: an unlock is "the mission before it has stars". */
export interface SaveData {
  v: 1
  /** best stars (1..3) by mission id; a mission never finished has no entry */
  stars: Record<string, 1 | 2 | 3>
}

/** The slice of `Storage` the save needs. localStorage fits; so does a plain object in a test. */
export interface SaveStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

const clampStars = (n: unknown): 1 | 2 | 3 | undefined => (n === 1 || n === 2 || n === 3 ? n : undefined)

/** Read the saved data. Missing, unreadable, corrupt or wrong-shaped data gives an empty save; bad entries are dropped. */
export function loadSave(storage: SaveStorage | null): SaveData {
  const empty: SaveData = { v: 1, stars: {} }
  if (!storage) return empty
  try {
    const raw = storage.getItem(SAVE_KEY)
    if (!raw) return empty
    const parsed: unknown = JSON.parse(raw)
    if (typeof parsed !== 'object' || parsed === null || (parsed as { v?: unknown }).v !== 1) return empty
    const src = (parsed as { stars?: unknown }).stars
    if (typeof src !== 'object' || src === null || Array.isArray(src)) return empty
    const stars: SaveData['stars'] = {}
    for (const [id, n] of Object.entries(src)) {
      const s = clampStars(n)
      if (s) stars[id] = s
    }
    return { v: 1, stars }
  } catch {
    return empty
  }
}

export interface Save {
  /** the current data; a new object after every change, so React can subscribe to it */
  readonly store: Store<SaveData>
  /** best stars for a mission, 0 if never finished */
  bestStars(id: string): Stars
  /** the first mission of a chapter is always open; the others open once the mission before them is finished */
  isUnlocked(id: string): boolean
  /** Keep the best result for a mission. Finishing with any stars unlocks the next mission in its chapter. */
  recordFinish(id: string, stars: number): void
  /** forget everything */
  resetProgress(): void
}

/**
 * The save: best stars per mission, backed by `storage` (pass `null` to keep it in memory only).
 * A storage that throws (private browsing, quota) never breaks the game; the save then lasts until the page closes.
 */
export function createSave(storage: SaveStorage | null): Save {
  const store = createStore<SaveData>(loadSave(storage))

  const persist = (data: SaveData) => {
    store.set(data)
    try {
      storage?.setItem(SAVE_KEY, JSON.stringify(data))
    } catch {
      /* keep playing without saving */
    }
  }

  const bestStars = (id: string): Stars => store.get().stars[id] ?? 0

  return {
    store,
    bestStars,
    isUnlocked(id) {
      const found = findMission(id)
      if (!found) return false
      return found.index === 0 || bestStars(found.chapter.missions[found.index - 1].id) > 0
    },
    recordFinish(id, stars) {
      const s = clampStars(Math.round(stars))
      if (!s || !findMission(id)) return
      if (s <= bestStars(id)) return
      persist({ v: 1, stars: { ...store.get().stars, [id]: s } })
    },
    resetProgress() {
      store.set({ v: 1, stars: {} })
      try {
        storage?.removeItem(SAVE_KEY)
      } catch {
        /* nothing to do */
      }
    },
  }
}

function browserStorage(): SaveStorage | null {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null // access itself can throw when storage is blocked
  }
}

/** The save the app uses. */
export const save = createSave(browserStorage())

/** Subscribe a component to the save; returns the save itself, so reading it after a change is up to date. */
export function useSave(): Save {
  useStore(save.store)
  return save
}
