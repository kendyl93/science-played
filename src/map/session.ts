/**
 * Whether the title has been dismissed in this browser session. Kept in sessionStorage, so it lasts until the tab
 * closes (a reload keeps it) but never beyond: the next visit opens on the title again. If storage is blocked it
 * falls back to memory, which lasts until the page reloads.
 */
const KEY = 'science-played:title-seen'
let inMemory = false

export function titleSeen(): boolean {
  if (inMemory) return true
  try {
    return sessionStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

export function markTitleSeen(): void {
  inMemory = true
  try {
    sessionStorage.setItem(KEY, '1')
  } catch {
    /* memory only */
  }
}

/** For tests. */
export function forgetTitleSeen(): void {
  inMemory = false
  try {
    sessionStorage.removeItem(KEY)
  } catch {
    /* nothing to do */
  }
}
