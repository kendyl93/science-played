import { findMission } from '../data/chapters'
import { createStore, useStore, type Store } from './store'

/** Bump the number when the saved shape changes; the old key is then ignored, not migrated. */
export const SAVE_KEY = 'science-played:v1'

export type Stars = 0 | 1 | 2 | 3

/**
 * What is written to storage. Best stars are saved (an unlock is "the mission before it has stars"), and the mission
 * last played in each chapter, so the hero can stand there when the planet view opens.
 */
export interface SaveData {
  v: 1
  /** best stars (1..3) by mission id; a mission never finished has no entry */
  stars: Record<string, 1 | 2 | 3>
  /** the mission last played, by chapter id; absent until a mission in the chapter is played */
  last?: Record<string, string>
  /** one-time things the player has seen, by key (`matter-2:intro`); cleared with the rest on a reset */
  seen?: Record<string, true>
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
    const data: SaveData = { v: 1, stars }
    const rawLast = (parsed as { last?: unknown }).last
    if (typeof rawLast === 'object' && rawLast !== null && !Array.isArray(rawLast)) {
      const last: Record<string, string> = {}
      // keep an entry only when the mission exists and belongs to the chapter it is filed under
      for (const [chapterId, missionId] of Object.entries(rawLast)) {
        if (typeof missionId === 'string' && findMission(missionId)?.chapter.id === chapterId) last[chapterId] = missionId
      }
      if (Object.keys(last).length) data.last = last
    }
    const rawSeen = (parsed as { seen?: unknown }).seen
    if (typeof rawSeen === 'object' && rawSeen !== null && !Array.isArray(rawSeen)) {
      const seen: Record<string, true> = {}
      for (const [key, v] of Object.entries(rawSeen)) if (v === true && key.length <= 64) seen[key] = true
      if (Object.keys(seen).length) data.seen = seen
    }
    return data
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
  /** the mission last played in a chapter, if any */
  lastPlayed(chapterId: string): string | undefined
  /** remember that a mission was played; the hero of its chapter stands there on the planet view */
  setLastPlayed(id: string): void
  /** has this one-time thing been seen (the Matter 2 intro, say) */
  hasSeen(key: string): boolean
  /** remember that it has been seen */
  markSeen(key: string): void
  /** forget everything, the seen flags included */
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
      persist({ ...store.get(), stars: { ...store.get().stars, [id]: s } })
    },
    lastPlayed(chapterId) {
      return store.get().last?.[chapterId]
    },
    setLastPlayed(id) {
      const found = findMission(id)
      if (!found || store.get().last?.[found.chapter.id] === id) return
      persist({ ...store.get(), last: { ...store.get().last, [found.chapter.id]: id } })
    },
    hasSeen(key) {
      return store.get().seen?.[key] === true
    },
    markSeen(key) {
      if (key.length > 64 || store.get().seen?.[key]) return
      persist({ ...store.get(), seen: { ...store.get().seen, [key]: true } })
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
