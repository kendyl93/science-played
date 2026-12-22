import { useSyncExternalStore } from 'react'
import { SoundKit, type KitEnv } from './kit'

export { SoundKit } from './kit'
export type { Cue, KitEnv, PlayOptions } from './kit'
export * from './catalog'

function browserEnv(): KitEnv {
  return {
    createContext() {
      try {
        const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        return Ctor ? new Ctor() : null
      } catch {
        return null
      }
    },
    createAudio: () => (typeof Audio === 'function' ? new Audio() : null),
    fetchBytes: (url) => fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))),
    storage: (() => {
      try {
        return window.localStorage
      } catch {
        return null
      }
    })(),
    now: () => performance.now(),
  }
}

/** The one kit every screen plays through (so the mute, the audio and the music are shared). */
export const sound = new SoundKit(browserEnv())

/** the sound toggle's state, for a React button */
export function useMuted(): boolean {
  return useSyncExternalStore(sound.mutedStore.subscribe, sound.mutedStore.get)
}
