import { describe, expect, it } from 'vitest'
import { SoundKit, type KitEnv } from './kit'
import { SOUND_KEY } from './prefs'

/** an environment with no speakers: the kit logs what it is asked for and plays nothing. The clock moves 100 ms a look. */
function env(stored: Record<string, string> = {}) {
  let t = 0
  const store = new Map(Object.entries(stored))
  const e: KitEnv = {
    createContext: () => null,
    createAudio: () => null,
    fetchBytes: () => Promise.reject(new Error('no network in a test')),
    storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v) },
    now: () => (t += 100),
  }
  return { e, store }
}

describe('the sound kit', () => {
  it('logs every cue it is asked for, with its level and pitch, even when nothing can be heard', () => {
    const kit = new SoundKit(env().e)
    kit.play('catchP')
    kit.play('chime', { rate: 2, gain: 0.5 })
    expect(kit.heard()).toEqual(['catchP', 'chime'])
    const chime = kit.cues[1]
    expect(chime.rate).toBeCloseTo(2)
    expect(chime.gain).toBeCloseTo(0.55 * 0.5)
    expect(chime.heard).toBe(false)
  })

  it('drops a copy of the same cue that comes within a few milliseconds, but not a different one', () => {
    let t = 1000
    const e: KitEnv = { ...env().e, now: () => t }
    const kit = new SoundKit(e)
    kit.play('hit')
    t += 10
    kit.play('hit')
    kit.play('boing')
    t += 60
    kit.play('hit')
    expect(kit.heard()).toEqual(['hit', 'boing', 'hit'])
  })

  it('starts on, mutes and unmutes, and remembers the choice for the next visit', () => {
    const { e, store } = env()
    const kit = new SoundKit(e)
    expect(kit.muted).toBe(false)
    kit.toggleMuted()
    expect(kit.muted).toBe(true)
    expect(store.get(SOUND_KEY)).toBe('off')
    const next = new SoundKit(env({ [SOUND_KEY]: 'off' }).e)
    expect(next.muted).toBe(true)
    next.setMuted(false)
    expect(next.muted).toBe(false)
  })

  it('tells a screen that watches the toggle when it changes', () => {
    const kit = new SoundKit(env().e)
    let calls = 0
    kit.mutedStore.subscribe(() => calls++)
    kit.setMuted(true)
    kit.setMuted(true)
    kit.setMuted(false)
    expect(calls).toBe(2)
  })

  it('does not start the audio until asked (a tap), and survives a browser with none', () => {
    const kit = new SoundKit(env().e)
    expect(kit.started).toBe(false)
    kit.init()
    expect(kit.started).toBe(false)
    expect(kit.running).toBe(false)
    expect(() => kit.ambient('swim').set(1)).not.toThrow()
  })

  it('does not fetch any music before the music is asked for, and not at all without a tap', () => {
    const urls: string[] = []
    const e: KitEnv = { ...env().e, fetchBytes: (u) => (urls.push(u), Promise.reject(new Error('x'))) }
    const kit = new SoundKit(e)
    kit.want('ui')
    expect(urls.length).toBeGreaterThan(0)
    expect(urls.every((u) => u.includes('/audio/sfx/'))).toBe(true)
    kit.music.play('penumbra')
    expect(kit.music.current).toBe(null)
    expect(urls.some((u) => u.includes('/music/'))).toBe(false)
  })
})
