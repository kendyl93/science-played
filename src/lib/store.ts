import { useSyncExternalStore } from 'react'

/**
 * A tiny external store: plain TypeScript code sets values, React overlays read them.
 * Game loops keep their state outside React; a store is how the few slow-changing
 * values (the readout, a card, a toast) reach the screen without a render per frame.
 */
export interface Store<T> {
  get(): T
  set(v: T): void
  subscribe(cb: () => void): () => void
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial
  const subs = new Set<() => void>()
  return {
    get: () => value,
    set(v) {
      if (Object.is(v, value)) return
      value = v
      subs.forEach((cb) => cb())
    },
    subscribe(cb) {
      subs.add(cb)
      return () => void subs.delete(cb)
    },
  }
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}
