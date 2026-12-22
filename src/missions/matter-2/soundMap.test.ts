import { describe, expect, it } from 'vitest'
import { SOUNDS } from '../../lib/audio'
import { BOUNCE_RATE, CATCH, cuesForForge, ELEMENT_STEPS, elementCues, humLevel, introCues, swimLevel, type IntroLook } from './soundMap'
import type { ForgeEvent } from './sim/forge'

const ids = (e: ForgeEvent, prev: Parameters<typeof cuesForForge>[1] = 'off') => cuesForForge(e, prev).map((c) => c.id)
const at: [number, number, number] = [0, 0, 0]

describe('which sound a rules event makes', () => {
  it('each kind of particle has its own catch sound', () => {
    expect(new Set(Object.values(CATCH)).size).toBe(4)
    expect(ids({ type: 'grab', kind: 'p', at })).toEqual(['catchP'])
    expect(ids({ type: 'grab', kind: 'n', at })).toEqual(['catchN'])
    expect(ids({ type: 'grab', kind: 'e', at })).toEqual(['catchE'])
    expect(ids({ type: 'grab', kind: 'a', at })).toEqual(['catchA'])
  })

  it('the charge flip rises for plus, falls for minus and clicks muted for off', () => {
    expect(ids({ type: 'setting', setting: 'plus' })).toEqual(['flipPlus'])
    expect(ids({ type: 'setting', setting: 'minus' })).toEqual(['flipMinus'])
    expect(ids({ type: 'setting', setting: 'off' }, 'plus')).toEqual(['flipOff'])
  })

  it('the tun curls and uncurls with its own sounds, and a locked flip has a soft no', () => {
    expect(ids({ type: 'setting', setting: 'tun' })).toEqual(['tunCurl'])
    expect(ids({ type: 'setting', setting: 'off' }, 'tun')).toEqual(['tunUncurl'])
    expect(ids({ type: 'locked', wanted: 'plus', held: 'tun' })).toEqual(['locked'])
  })

  it('a nucleon sticking and an electron settling are different sounds', () => {
    expect(ids({ type: 'placed', kind: 'p', where: 'nucleus', at })).toEqual(['stick'])
    expect(ids({ type: 'placed', kind: 'n', where: 'nucleus', at })).toEqual(['stick'])
    expect(ids({ type: 'placed', kind: 'e', where: 's1', at })).toEqual(['settle'])
  })

  it('a bounce is a boing (its pitch says why) and a hit is the dull thud', () => {
    for (const kind of ['repel', 'full', 'fall', 'neutral'] as const) {
      const [c] = cuesForForge({ type: 'bounce', kind, particle: 'e', at }, 'off')
      expect(c.id).toBe('boing')
      expect(c.rate).toBe(BOUNCE_RATE[kind])
    }
    expect(new Set(Object.values(BOUNCE_RATE)).size).toBe(4)
    expect(ids({ type: 'hit', kind: 'alpha', at })).toEqual(['hit'])
    expect(ids({ type: 'hit', kind: 'charge', at })).toEqual(['hit'])
  })

  it('neon made is the big swell with a harp over it', () => {
    expect(ids({ type: 'win' })).toEqual(['neon', 'neonHarp'])
  })

  it('events with no sound of their own (a reset, an element change) make none; the game gives elements a chime', () => {
    expect(ids({ type: 'reset' })).toEqual([])
    expect(ids({ type: 'element', protons: 6 })).toEqual([])
  })

  it('every cue it can name is in the kit', () => {
    const all: ForgeEvent[] = [
      { type: 'setting', setting: 'tun' }, { type: 'locked', wanted: 'plus', held: 'tun' }, { type: 'grab', kind: 'a', at },
      { type: 'placed', kind: 'e', where: 'px', at }, { type: 'bounce', kind: 'full', particle: 'e', at }, { type: 'hit', kind: 'alpha', at },
      { type: 'win' }, { type: 'hint', hint: 'pull', kind: 'e' },
    ]
    for (const e of all) for (const c of cuesForForge(e, 'off')) expect(SOUNDS).toHaveProperty(c.id)
  })
})

describe('the chime that climbs with each element', () => {
  it('rises with every element from helium to neon', () => {
    const rates = [2, 3, 4, 5, 6, 7, 8, 9, 10].map((z) => elementCues(z, 'card')[0].rate!)
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1])
    expect(Object.keys(ELEMENT_STEPS)).toHaveLength(9)
  })
  it('keeps the chime within the range a kalimba can be pitched', () => {
    for (const z of Object.keys(ELEMENT_STEPS).map(Number)) {
      const r = elementCues(z, 'card')[0].rate!
      expect(r).toBeGreaterThanOrEqual(0.5)
      expect(r).toBeLessThanOrEqual(1.6)
    }
  })
  it('is soft for the elements that get only a chip, and carbon adds the bigger swell', () => {
    expect(elementCues(4, 'chip')[0].id).toBe('chimeSoft')
    expect(elementCues(2, 'card')[0].id).toBe('chime')
    expect(elementCues(6, 'card').map((c) => c.id)).toEqual(['chime', 'swell'])
    expect(elementCues(1, 'chip')).toEqual([])
  })
})

describe('the dive', () => {
  const look = (over: Partial<IntroLook>): IntroLook => ({ mode: 'full', phase: 'zoom', pv: 0, card: null, ...over })
  it('starts with a whoosh, and the short version too; a restart (no intro) is silent', () => {
    expect(introCues(null, look({})).map((c) => c.id)).toEqual(['whoosh'])
    expect(introCues(null, look({ mode: 'short' })).map((c) => c.id)).toEqual(['whoosh'])
    expect(introCues(null, look({ mode: 'none', phase: 'done' }))).toEqual([])
  })
  it('ripples once, as the camera passes the drop\'s skin', () => {
    expect(introCues(look({ pv: 0.4 }), look({ pv: 0.45 })).map((c) => c.id)).toEqual(['ripple'])
    expect(introCues(look({ pv: 0.45 }), look({ pv: 0.5 }))).toEqual([])
  })
  it('touches softly as each size card slides in, not on every frame of it', () => {
    expect(introCues(look({ card: null }), look({ card: 0 })).map((c) => c.id)).toEqual(['introCard'])
    expect(introCues(look({ card: 0 }), look({ card: 0 }))).toEqual([])
    expect(introCues(look({ card: 0 }), look({ card: null }))).toEqual([])
  })
  it('bursts into the electron cloud with a whoosh and a low thud', () => {
    expect(introCues(look({ pv: 2 }), look({ pv: 2, phase: 'fall' })).map((c) => c.id)).toEqual(['burst', 'burstThud'])
  })
})

describe('the swim and the hum', () => {
  it('the swim follows speed: silent at rest, full at top speed, and softer when curled', () => {
    expect(swimLevel(0, 7, false)).toBe(0)
    expect(swimLevel(7, 7, false)).toBe(1)
    expect(swimLevel(14, 7, false)).toBe(1)
    expect(swimLevel(3.5, 7, false)).toBeGreaterThan(0)
    expect(swimLevel(3.5, 7, false)).toBeLessThan(swimLevel(7, 7, false))
    expect(swimLevel(7, 7, true)).toBeLessThan(0.5)
  })
  it('the hum grows toward the nucleus, is gone far away, and the neon glow lifts it', () => {
    expect(humLevel(14, 0)).toBe(0)
    expect(humLevel(2.8, 0)).toBeGreaterThan(humLevel(7, 0))
    expect(humLevel(7, 0)).toBeGreaterThan(humLevel(11, 0))
    expect(humLevel(14, 1)).toBeGreaterThan(0.3)
    expect(humLevel(0, 1)).toBeLessThanOrEqual(1)
  })
})
