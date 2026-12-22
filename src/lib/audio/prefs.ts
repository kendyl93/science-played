/** The sound toggle (music and effects together) is remembered across visits. Its own key: a progress reset leaves it alone. */
export const SOUND_KEY = 'science-played:sound'

export interface PrefStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

/** true when the player turned the sound off; anything missing, unreadable or odd means on */
export function loadMuted(storage: PrefStorage | null): boolean {
  try {
    return storage?.getItem(SOUND_KEY) === 'off'
  } catch {
    return false
  }
}

export function saveMuted(storage: PrefStorage | null, muted: boolean) {
  try {
    storage?.setItem(SOUND_KEY, muted ? 'off' : 'on')
  } catch {
    // private mode or a full disk: the choice lasts until the page closes
  }
}
