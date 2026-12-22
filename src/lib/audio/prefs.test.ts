import { describe, expect, it } from 'vitest'
import { loadMuted, saveMuted, SOUND_KEY } from './prefs'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

describe('the remembered sound toggle', () => {
  it('is on until the player turns it off', () => {
    expect(loadMuted(memory())).toBe(false)
    expect(loadMuted(null)).toBe(false)
  })
  it('remembers off, and on again', () => {
    const s = memory()
    saveMuted(s, true)
    expect(s.m.get(SOUND_KEY)).toBe('off')
    expect(loadMuted(s)).toBe(true)
    saveMuted(s, false)
    expect(loadMuted(s)).toBe(false)
  })
  it('treats anything odd as on, and survives storage that throws', () => {
    const s = memory()
    s.setItem(SOUND_KEY, 'banana')
    expect(loadMuted(s)).toBe(false)
    const broken = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') } }
    expect(loadMuted(broken)).toBe(false)
    expect(() => saveMuted(broken, true)).not.toThrow()
  })
})
