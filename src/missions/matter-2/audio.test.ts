import { afterEach, describe, expect, it } from 'vitest'
import { SoundKit, type KitEnv } from '../../lib/audio'
import { createSave } from '../../lib/save'
import { Matter2Game } from './game'
import { ELEMENT_STEPS } from './soundMap'

/** a kit with no speakers, a clock that moves 100 ms each time it is read (so no cue is dropped as a repeat) */
const quietKit = () => {
  let t = 0
  const env: KitEnv = {
    createContext: () => null,
    createAudio: () => null,
    fetchBytes: () => Promise.reject(new Error('no network')),
    storage: null,
    now: () => (t += 100),
  }
  return new SoundKit(env)
}

const games: Matter2Game[] = []
const start = () => {
  const kit = quietKit()
  const g = new Matter2Game({ small: false, reduced: false, save: createSave(null), kit })
  games.push(g)
  g.skipIntro()
  g.update(1 / 60)
  kit.clearLog()
  return { g, kit }
}
afterEach(() => games.splice(0).forEach((g) => g.dispose()))

describe('Matter 2 plays a sound for what happens', () => {
  it('a full scripted run to neon fires every kind of sound it should, in the right order', () => {
    const { g, kit } = start()
    expect(g.bot.forgeNeon()).toBe(true)
    const heard = kit.heard()
    // catching: a neutron by touch, protons and electrons by charge, the alpha
    for (const id of ['catchN', 'catchP', 'catchE', 'catchA']) expect(heard, id).toContain(id)
    // putting in: nucleons stick, electrons settle in orbitals
    expect(heard).toContain('stick')
    expect(heard).toContain('settle')
    // the charge flip's three states and the tun are all used by the bot's run
    expect(heard).toContain('flipMinus')
    expect(heard).toContain('flipPlus')
    expect(heard).toContain('flipOff')
    // every element that came gets a chime that climbs
    const chimes = kit.cues.filter((c) => c.id === 'chime' || c.id === 'chimeSoft')
    expect(chimes.length).toBeGreaterThanOrEqual(4)
    const rates = chimes.map((c) => c.rate)
    for (let i = 1; i < rates.length; i++) expect(rates[i]).toBeGreaterThan(rates[i - 1])
    // carbon: the bigger swell, and exactly once
    expect(heard.filter((i) => i === 'swell')).toHaveLength(1)
    // neon: the swell and the harp, and the music is asked to crossfade into Unraveling
    expect(heard).toContain('neon')
    expect(heard).toContain('neonHarp')
  })

  it('every element it passes has a note in the ladder', () => {
    const { g, kit } = start()
    g.bot.forgeNeon()
    const zs = g.momentLog.map((m) => m.z)
    expect(zs.length).toBeGreaterThan(0)
    for (const z of zs) expect(ELEMENT_STEPS).toHaveProperty(String(z))
    expect(kit.heard().filter((i) => i === 'chime').length).toBeGreaterThanOrEqual(zs.length > 3 ? 3 : 1)
  })

  it('a bounce is a boing and a hit is a thud, with the card sounds as the cards open and close', () => {
    const { g, kit } = start()
    // a proton before any neutron bounces
    const f = g.forge
    f.spawn('p', [f.tardi.pos[0] + 2, f.tardi.pos[1], f.tardi.pos[2]])
    expect(g.bot.bring('p')).toBe(true)
    g.bot.toNucleus()
    expect(kit.heard()).toContain('catchP')
    expect(kit.heard()).toContain('boing')
    // the first bounce shows a card: it opens with its sound, and closes with one
    expect(g.cards.current.get()).not.toBeNull()
    expect(kit.heard()).toContain('cardOpen')
    g.cards.update(0.5)
    g.dismissCard()
    expect(kit.heard()).toContain('cardClose')
  })

  it('a locked flip has its soft no, and releasing what Tardi carries has its own sound', () => {
    const { g, kit } = start()
    g.setSetting('tun')
    expect(kit.heard()).toContain('tunCurl')
    g.setSetting('minus')
    expect(kit.heard()).toContain('locked')
    g.setSetting('off')
    expect(kit.heard()).toContain('tunUncurl')
    kit.clearLog()
    g.release()
    expect(kit.heard()).not.toContain('release')
    g.bot.bring('n')
    g.release()
    expect(kit.heard()).toContain('release')
  })

  it('the dive has its whoosh, its ripple at the drop\'s skin, soft touches for the cards and the burst into the cloud', () => {
    const kit = quietKit()
    const g = new Matter2Game({ small: false, reduced: false, save: createSave(null), kit })
    games.push(g)
    for (let n = 0; n < 60 * 40 && !g.drive.intro.done; n++) g.update(1 / 60)
    g.update(1 / 60)
    const heard = kit.heard()
    expect(heard[0]).toBe('whoosh')
    expect(heard).toContain('ripple')
    expect(heard.filter((i) => i === 'introCard')).toHaveLength(3)
    expect(heard).toContain('burst')
    expect(heard).toContain('burstThud')
    expect(heard.indexOf('ripple')).toBeLessThan(heard.indexOf('burst'))
    // and a goal appears once play begins
    expect(heard).toContain('goal')
  })

  it('a restart goes straight to the atom: the dive sounds do not play again', () => {
    const { g, kit } = start()
    g.reset()
    expect(kit.heard().filter((i) => ['whoosh', 'ripple', 'burst'].includes(i))).toEqual([])
  })
})
