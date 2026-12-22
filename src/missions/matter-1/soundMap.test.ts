import { describe, expect, it } from 'vitest'
import { AMBIENT, GROUPS, SOUNDS, semi, type SoundId } from '../../lib/audio'
import type { HitKind, SoundEvent } from './sim/host'
import { N } from './sim/level'
import { MOMENTS, type MomentId } from './sim/moments'
import { Sim } from './sim/state'
import { cuesFor, Feet, levelsFor, LAND_SPEED, MOMENT_STEPS, phaseWork, STRIDE, workCues, type Cue } from './soundMap'
import { TM, TB } from './sim/argon'
import { COL_X0 } from './sim/level'

const sim = () => {
  const s = new Sim({ emit: () => undefined, toast: () => undefined, holdToast: () => undefined, win: () => undefined })
  s.reset()
  s.respawn()
  return s
}
const ids = (cs: Cue[]) => cs.map((c) => c.id)
const MOMENT_IDS = Object.keys(MOMENTS) as MomentId[]
const HITS: HitKind[] = ['atom', 'shock', 'trapped']

/** every event the sim can send */
const EVENTS: SoundEvent[] = [
  ...HITS.map((kind): SoundEvent => ({ type: 'hit', kind })),
  ...(['heat', 'cool', 'master'] as const).flatMap((kind): SoundEvent[] => [{ type: 'lever', kind, on: true }, { type: 'lever', kind, on: false }]),
  { type: 'autoOff', delay: 0.07 },
  { type: 'jump' },
  { type: 'curl', on: true },
  { type: 'curl', on: false },
  ...MOMENT_IDS.flatMap((id): SoundEvent[] => [{ type: 'moment', id }, { type: 'chip', id }]),
  { type: 'door' },
  { type: 'win' },
]

describe('Matter 1 events to sounds', () => {
  it('gives every event at least one cue, and every cue is a real recorded cue', () => {
    for (const e of EVENTS) {
      const cues = cuesFor(e)
      expect(cues.length, JSON.stringify(e)).toBeGreaterThan(0)
      for (const c of cues) expect(SOUNDS, c.id).toHaveProperty(c.id)
    }
  })

  it('stays in the files Matter 1 fetches, so nothing it plays is missing', () => {
    const group: readonly string[] = GROUPS.matter1
    const used = new Set<SoundId>()
    for (const e of EVENTS) cuesFor(e).forEach((c) => used.add(c.id))
    for (const c of ['pitter1', 'pitter2', 'land', 'icecrack', 'drip', 'tinkle', 'cardClose', 'hint', 'button', 'win', 'winChime', 'star', 'unlock'] as SoundId[]) used.add(c)
    for (const id of used) expect(group, `${id} -> ${SOUNDS[id].file}`).toContain(SOUNDS[id].file)
    for (const [id, a] of Object.entries(AMBIENT)) if (['bubbles', 'steam', 'wind', 'crackle', 'swim'].includes(id)) expect(group, id).toContain(a.file)
  })

  it('keeps each cue soft: a hit is a thud, never a loud or high one', () => {
    for (const e of EVENTS)
      for (const c of cuesFor(e)) {
        const level = SOUNDS[c.id].gain * (c.gain ?? 1)
        expect(level, `${JSON.stringify(e)} ${c.id}`).toBeLessThanOrEqual(0.85)
        const rate = ('rate' in SOUNDS[c.id] ? (SOUNDS[c.id] as { rate: number }).rate : 1) * (c.rate ?? 1)
        expect(rate).toBeGreaterThanOrEqual(0.5)
        expect(rate).toBeLessThanOrEqual(2.2)
      }
  })

  it('a hot atom is a thud, a plasma shock is a zap under a lighter thud, the freezing trap a thud and an ice crack', () => {
    expect(ids(cuesFor({ type: 'hit', kind: 'atom' }))).toEqual(['hit'])
    expect(ids(cuesFor({ type: 'hit', kind: 'shock' }))).toEqual(['zap', 'hit'])
    expect(ids(cuesFor({ type: 'hit', kind: 'trapped' }))).toEqual(['hit', 'icecrack'])
  })

  it('a heat lever and a cool lever sound different, and switching one off is a tock', () => {
    const on = (kind: 'heat' | 'cool' | 'master') => cuesFor({ type: 'lever', kind, on: true })[0].id
    expect(on('heat')).toBe('leverHeat')
    expect(on('cool')).toBe('leverCool')
    expect(on('master')).toBe('leverCool')
    expect(SOUNDS.leverHeat.rate).toBeLessThan(SOUNDS.leverCool.rate)
    expect(ids(cuesFor({ type: 'lever', kind: 'heat', on: false }))).toEqual(['leverOff'])
  })

  it('the lockout is a tock and then a soft no, both after the delay it was given', () => {
    const cs = cuesFor({ type: 'autoOff', delay: 0.19 })
    expect(ids(cs)).toEqual(['leverOff', 'locked'])
    expect(cs[0].delay).toBeCloseTo(0.19)
    expect(cs[1].delay).toBeGreaterThan(0.19)
  })

  it('curling and uncurling are the tun sounds Matter 2 uses; a jump is a small hop; the door is a latch then a chime', () => {
    expect(ids(cuesFor({ type: 'curl', on: true }))).toEqual(['tunCurl'])
    expect(ids(cuesFor({ type: 'curl', on: false }))).toEqual(['tunUncurl'])
    expect(ids(cuesFor({ type: 'jump' }))).toEqual(['hop'])
    expect(ids(cuesFor({ type: 'door' }))).toEqual(['unlock', 'exitOpen'])
  })

  it('every state-change card opens with the card sound and a chime, with its own texture under it', () => {
    for (const id of MOMENT_IDS) {
      const cs = cuesFor({ type: 'moment', id })
      expect(cs[0].id).toBe('cardOpen')
      expect(cs[1].id).toBe('chime')
      expect(cs[1].rate).toBeCloseTo(semi(MOMENT_STEPS[id]))
      expect(cs.length, id).toBeGreaterThan(2)
    }
    expect(ids(cuesFor({ type: 'moment', id: 'melting' }))).toContain('icecrack')
    expect(ids(cuesFor({ type: 'moment', id: 'boiling' }))).toContain('bubble')
    expect(ids(cuesFor({ type: 'moment', id: 'plasma' }))).toContain('zap')
  })

  it('the chimes climb with the heat and fall with the cooling: plasma forming rises, its reverse falls', () => {
    const S = MOMENT_STEPS
    expect(S.melting).toBeLessThan(S.boiling)
    expect(S.boiling).toBeLessThan(S.ionizing)
    expect(S.ionizing).toBeLessThan(S.plasma)
    expect(S.freezing).toBeLessThan(S.melting)
    expect(S.condensing).toBeLessThan(S.boiling)
    expect(S.recombining).toBeLessThan(S.ionizing)
  })

  it('a chip is a soft chime at the same pitch as its card', () => {
    for (const id of MOMENT_IDS) {
      const [c] = cuesFor({ type: 'chip', id })
      expect(c.id).toBe('chimeSoft')
      expect(c.rate).toBeCloseTo(semi(MOMENT_STEPS[id]))
    }
  })
})

describe('Tardi\'s feet', () => {
  it('step once per stride on the ground, alternating, and only while walking', () => {
    const s = sim()
    const f = new Feet()
    s.tardi.ground = true
    s.tardi.vx = 4.2
    const heard: string[] = []
    for (let i = 0; i < 60; i++) heard.push(...ids(f.frame(s, 1 / 60)))
    // 4.2 units in a second
    expect(heard.length).toBe(Math.floor(4.2 / STRIDE))
    expect(heard[0]).toBe('pitter1')
    expect(heard[1]).toBe('pitter2')
    // standing still, curled up, in the liquid, in the air or after the win: silent
    for (const set of [() => (s.tardi.vx = 0), () => ((s.tardi.vx = 4.2), (s.tardi.curl = true)), () => ((s.tardi.curl = false), (s.tardi.inLiquid = true)), () => ((s.tardi.inLiquid = false), (s.tardi.ground = false)), () => ((s.tardi.ground = true), (s.won = true))]) {
      set()
      const g = new Feet()
      let n = 0
      for (let i = 0; i < 120; i++) n += g.frame(s, 1 / 60).length
      expect(n).toBe(0)
    }
  })

  it('land softly after a real fall, louder for a longer one, and not after a hop', () => {
    const s = sim()
    const f = new Feet()
    s.tardi.ground = false
    s.tardi.vy = -(LAND_SPEED + 4)
    f.frame(s, 1 / 60)
    s.tardi.ground = true
    s.tardi.vy = 0
    const cs = f.frame(s, 1 / 60)
    expect(ids(cs)).toEqual(['land'])
    expect(cs[0].gain).toBeGreaterThan(0.5)
    // a hop's landing is too slow to count
    s.tardi.ground = false
    s.tardi.vy = -2
    f.frame(s, 1 / 60)
    s.tardi.ground = true
    s.tardi.vy = 0
    expect(f.frame(s, 1 / 60)).toEqual([])
  })
})

describe('the steady sounds', () => {
  it('are all silent in the cold, with the crystal wall standing', () => {
    const l = levelsFor(sim(), 0)
    expect(l).toEqual({ bubbles: 0, steam: 0, wind: 0, crackle: 0, swim: 0 })
  })

  it('bubbles while boiling (quieter while condensing), not at a standstill', () => {
    const s = sim()
    s.T = TB
    s.melt = 1
    s.boil = 0.5
    expect(levelsFor(s, 0).bubbles).toBe(0)
    s.L.burner.on = true
    expect(levelsFor(s, 0).bubbles).toBe(1)
    s.L.burner.on = false
    s.L.freezer.on = true
    expect(levelsFor(s, 0).bubbles).toBe(0.5)
  })

  it('hiss with the gas, more when it is hotter and more of it is gas', () => {
    const s = sim()
    s.melt = 1
    s.boil = 1
    s.nGas = N / 2
    s.T = TB
    const a = levelsFor(s, 0).steam
    s.T = 5000
    const b = levelsFor(s, 0).steam
    s.nGas = N
    const c = levelsFor(s, 0).steam
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeGreaterThan(b)
    expect(c).toBeLessThanOrEqual(1)
  })

  it('the rising air is full while Tardi rides it curled up, faint while the plate only heats', () => {
    const s = sim()
    s.melt = 1
    s.boil = 1
    s.T = 500
    s.L.plate.on = true
    s.tardi.x = COL_X0 + 1
    s.tardi.curl = false
    expect(levelsFor(s, 0).wind).toBeCloseTo(0.3)
    s.tardi.curl = true
    expect(levelsFor(s, 0).wind).toBe(1)
    s.tardi.x = 3
    expect(levelsFor(s, 0).wind).toBeCloseTo(0.3)
    s.L.plate.on = false
    expect(levelsFor(s, 0).wind).toBe(0)
  })

  it('crackle with the ionised share: a little at 1%, full at half', () => {
    const s = sim()
    const at = (x: number) => levelsFor(s, x).crackle
    expect(at(0)).toBe(0)
    expect(at(0.01)).toBeGreaterThan(0.1)
    expect(at(0.01)).toBeLessThan(0.2)
    expect(at(0.5)).toBe(1)
    expect(at(0.9)).toBe(1)
  })

  it('swim in the liquid, more when Tardi moves', () => {
    const s = sim()
    s.tardi.inLiquid = true
    const still = levelsFor(s, 0).swim
    s.tardi.vx = 3
    expect(levelsFor(s, 0).swim).toBeGreaterThan(still)
    s.tardi.inLiquid = false
    expect(levelsFor(s, 0).swim).toBe(0)
  })
})

describe('melting and freezing', () => {
  it('are named only at the melting point, with the heat moving the crystal', () => {
    const s = sim()
    s.T = TM
    s.melt = 0.5
    expect(phaseWork(s)).toBeNull()
    s.L.burner.on = true
    expect(phaseWork(s)).toBe('melting')
    s.L.burner.on = false
    s.L.freezer.on = true
    expect(phaseWork(s)).toBe('freezing')
    s.melt = 1
    expect(phaseWork(s)).toBeNull()
    s.melt = 0.5
    s.T = 90
    expect(phaseWork(s)).toBeNull()
  })

  it('crack and drip while melting, tinkle while freezing, and nothing otherwise', () => {
    const rolls = (v: number) => () => v
    expect(ids(workCues('melting', 0.1, rolls(0)))).toEqual(['icecrack', 'drip'])
    expect(ids(workCues('freezing', 0.1, rolls(0)))).toEqual(['tinkle'])
    expect(workCues(null, 0.1, rolls(0))).toEqual([])
    expect(workCues('melting', 0.1, rolls(0.99))).toEqual([])
  })
})
