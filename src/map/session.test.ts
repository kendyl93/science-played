import { afterEach, describe, expect, it, vi } from 'vitest'
import { forgetTitleSeen, markTitleSeen, titleSeen } from './session'

afterEach(() => {
  vi.unstubAllGlobals()
  forgetTitleSeen()
})

/** a sessionStorage stand-in */
function fakeStorage() {
  const data = new Map<string, string>()
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  }
}

describe('title session flag', () => {
  it('starts unseen, and remembers the dismissal', () => {
    vi.stubGlobal('sessionStorage', fakeStorage())
    expect(titleSeen()).toBe(false)
    markTitleSeen()
    expect(titleSeen()).toBe(true)
  })

  it('lives in sessionStorage only, never localStorage', () => {
    const session = fakeStorage(), local = fakeStorage()
    vi.stubGlobal('sessionStorage', session)
    vi.stubGlobal('localStorage', local)
    markTitleSeen()
    expect(session.data.size).toBe(1)
    expect(local.data.size).toBe(0)
  })

  it('a new browser session (empty sessionStorage) shows the title again', () => {
    const first = fakeStorage()
    vi.stubGlobal('sessionStorage', first)
    markTitleSeen()
    forgetTitleSeen() // the memory flag belongs to this page load; a new tab starts clean
    vi.stubGlobal('sessionStorage', fakeStorage())
    expect(titleSeen()).toBe(false)
  })

  it('falls back to memory when storage throws', () => {
    vi.stubGlobal('sessionStorage', {
      getItem: () => { throw new Error('blocked') },
      setItem: () => { throw new Error('blocked') },
      removeItem: () => { throw new Error('blocked') },
    })
    expect(titleSeen()).toBe(false)
    markTitleSeen()
    expect(titleSeen()).toBe(true)
  })
})
