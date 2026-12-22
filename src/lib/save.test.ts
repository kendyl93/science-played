import { describe, expect, it } from 'vitest'
import { createSave, SAVE_KEY, type SaveStorage } from './save'

function memoryStorage(initial?: string): SaveStorage & { data: Map<string, string> } {
  const data = new Map<string, string>()
  if (initial !== undefined) data.set(SAVE_KEY, initial)
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  }
}

describe('save', () => {
  it('starts empty, with only the first mission of a chapter unlocked', () => {
    const s = createSave(memoryStorage())
    expect(s.bestStars('matter-1')).toBe(0)
    expect(s.isUnlocked('matter-1')).toBe(true)
    expect(s.isUnlocked('matter-2')).toBe(false)
    expect(s.isUnlocked('nope-9')).toBe(false)
  })

  it('keeps the best stars, never a worse result', () => {
    const s = createSave(memoryStorage())
    s.recordFinish('matter-1', 2)
    s.recordFinish('matter-1', 1)
    expect(s.bestStars('matter-1')).toBe(2)
    s.recordFinish('matter-1', 3)
    expect(s.bestStars('matter-1')).toBe(3)
  })

  it('unlocks the next mission in the chapter on any finish', () => {
    const s = createSave(memoryStorage())
    s.recordFinish('matter-1', 1)
    expect(s.isUnlocked('matter-2')).toBe(true)
  })

  it('ignores bad stars and unknown missions', () => {
    const store = memoryStorage()
    const s = createSave(store)
    s.recordFinish('matter-1', 0)
    s.recordFinish('matter-1', 4)
    s.recordFinish('matter-1', NaN)
    s.recordFinish('ghost-1', 3)
    expect(s.bestStars('matter-1')).toBe(0)
    expect(store.data.size).toBe(0)
  })

  it('survives a reload: a new save reads what the old one wrote', () => {
    const store = memoryStorage()
    createSave(store).recordFinish('matter-1', 3)
    const again = createSave(store)
    expect(again.bestStars('matter-1')).toBe(3)
    expect(again.isUnlocked('matter-2')).toBe(true)
  })

  it('reset forgets everything and clears the key', () => {
    const store = memoryStorage()
    const s = createSave(store)
    s.recordFinish('matter-1', 3)
    s.resetProgress()
    expect(s.bestStars('matter-1')).toBe(0)
    expect(s.isUnlocked('matter-2')).toBe(false)
    expect(store.data.has(SAVE_KEY)).toBe(false)
  })

  it('remembers the mission last played per chapter, and a reload keeps it', () => {
    const store = memoryStorage()
    const s = createSave(store)
    expect(s.lastPlayed('matter')).toBeUndefined()
    s.setLastPlayed('matter-1')
    expect(s.lastPlayed('matter')).toBe('matter-1')
    s.recordFinish('matter-1', 2) // saving stars must not drop it
    expect(createSave(store).lastPlayed('matter')).toBe('matter-1')
    s.setLastPlayed('ghost-1')
    expect(s.lastPlayed('ghost')).toBeUndefined()
    s.resetProgress()
    expect(s.lastPlayed('matter')).toBeUndefined()
  })

  it('drops a last-played entry that names a mission from another chapter', () => {
    const s = createSave(memoryStorage('{"v":1,"stars":{},"last":{"matter":"matter-2","life":"matter-1","earth":7}}'))
    expect(s.lastPlayed('matter')).toBe('matter-2')
    expect(s.lastPlayed('life')).toBeUndefined()
    expect(s.lastPlayed('earth')).toBeUndefined()
  })

  it('remembers one-time things as seen (the Matter 2 intro), across a reload, until a reset', () => {
    const store = memoryStorage()
    const s = createSave(store)
    expect(s.hasSeen('matter-2:intro')).toBe(false)
    s.markSeen('matter-2:intro')
    expect(s.hasSeen('matter-2:intro')).toBe(true)
    s.recordFinish('matter-1', 2) // saving stars must not drop it
    expect(createSave(store).hasSeen('matter-2:intro')).toBe(true)
    expect(createSave(store).hasSeen('matter-2:other')).toBe(false)
    s.resetProgress()
    expect(s.hasSeen('matter-2:intro')).toBe(false)
    expect(createSave(store).hasSeen('matter-2:intro')).toBe(false)
  })

  it('reads seen flags it can trust and drops the rest', () => {
    const s = createSave(memoryStorage('{"v":1,"stars":{},"seen":{"matter-2:intro":true,"x":false,"y":1,"' + 'k'.repeat(80) + '":true}}'))
    expect(s.hasSeen('matter-2:intro')).toBe(true)
    expect(s.hasSeen('x')).toBe(false)
    expect(s.hasSeen('y')).toBe(false)
    expect(Object.keys(s.store.get().seen ?? {})).toEqual(['matter-2:intro'])
    for (const bad of ['"seen"', '[true]', '5']) expect(createSave(memoryStorage(`{"v":1,"stars":{},"seen":${bad}}`)).hasSeen('matter-2:intro')).toBe(false)
  })

  it('treats corrupt data as an empty save', () => {
    for (const bad of ['{not json', 'null', '42', '[]', '{"v":2,"stars":{"matter-1":3}}', '{"v":1}', '{"v":1,"stars":[1]}']) {
      const s = createSave(memoryStorage(bad))
      expect(s.bestStars('matter-1')).toBe(0)
      expect(s.isUnlocked('matter-1')).toBe(true)
    }
  })

  it('drops bad entries but keeps good ones, and recovers by writing a clean save', () => {
    const store = memoryStorage('{"v":1,"stars":{"matter-1":2,"matter-2":"x","life-1":9}}')
    const s = createSave(store)
    expect(s.bestStars('matter-1')).toBe(2)
    expect(s.bestStars('matter-2')).toBe(0)
    s.recordFinish('matter-2', 1)
    expect(JSON.parse(store.data.get(SAVE_KEY)!)).toEqual({ v: 1, stars: { 'matter-1': 2, 'matter-2': 1 } })
  })

  it('keeps playing when storage throws', () => {
    const broken: SaveStorage = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    const s = createSave(broken)
    s.recordFinish('matter-1', 2)
    expect(s.bestStars('matter-1')).toBe(2)
    s.resetProgress()
    expect(s.bestStars('matter-1')).toBe(0)
    expect(createSave(null).isUnlocked('matter-1')).toBe(true)
  })
})
