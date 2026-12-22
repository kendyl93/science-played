import { describe, expect, it } from 'vitest'
import { Cards, CARD_LIFE, MIN_SHOW, type CardView } from './cards'

const bounce = (k: 'repel' | 'full'): CardView => ({ type: 'bounce', kind: k, title: k, why: k })
const fin: CardView = { type: 'finale' }

describe('the card slot', () => {
  it('shows a card at once when the slot is empty', () => {
    const c = new Cards()
    expect(c.show(bounce('repel'))).toBe(true)
    expect(c.current.get()).toMatchObject({ kind: 'repel' })
  })

  it('holds a new card back while the current one is fresh, then shows it', () => {
    const c = new Cards()
    c.show(bounce('repel'))
    expect(c.show(fin)).toBe(false)
    c.update(MIN_SHOW - 0.5)
    expect(c.current.get()).toMatchObject({ type: 'bounce' })
    c.update(0.6)
    expect(c.current.get()).toEqual(fin)
  })

  it('only the latest waiting card is kept', () => {
    const c = new Cards()
    c.show(bounce('repel'))
    c.show(bounce('full'))
    c.show(fin)
    c.update(MIN_SHOW + 0.1)
    expect(c.current.get()).toEqual(fin)
    expect(c.log.map((x) => x.type)).toEqual(['bounce', 'finale'])
  })

  it('replaces an older card at once', () => {
    const c = new Cards()
    c.show(bounce('repel'))
    c.update(MIN_SHOW + 1)
    expect(c.show(fin)).toBe(true)
    expect(c.current.get()).toEqual(fin)
  })

  it('closes by itself after its life', () => {
    const c = new Cards()
    c.show(bounce('repel'))
    c.update(CARD_LIFE.bounce - 0.1)
    expect(c.current.get()).not.toBeNull()
    c.update(0.2)
    expect(c.current.get()).toBeNull()
  })

  it('a key or a tap closes it, but not in its first moments', () => {
    const c = new Cards()
    c.show(bounce('repel'))
    expect(c.dismiss()).toBe(false)
    c.update(0.5)
    expect(c.dismiss()).toBe(true)
    expect(c.current.get()).toBeNull()
  })

  it('a reset empties the slot and the log', () => {
    const c = new Cards()
    c.show(fin)
    c.reset()
    expect(c.current.get()).toBeNull()
    expect(c.log).toHaveLength(0)
  })
})
