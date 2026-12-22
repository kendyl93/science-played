/// <reference types="node" />
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EFFECT_CREDITS, MUSIC_CREDITS } from '../credits'
import { AMBIENT, FILES, GROUPS, MUSIC, SOUNDS } from './catalog'

const root = new URL('../../../', import.meta.url).pathname

describe('the sound catalogue', () => {
  it('has a built file for every sound it lists, and every cue and loop uses a listed file', () => {
    for (const f of FILES) expect(existsSync(`${root}public/audio/sfx/${f}.m4a`), f).toBe(true)
    for (const [id, d] of Object.entries(SOUNDS)) expect(FILES, id).toContain(d.file)
    for (const [id, d] of Object.entries(AMBIENT)) expect(FILES, id).toContain(d.file)
    for (const g of Object.values(GROUPS)) for (const f of g) expect(FILES).toContain(f)
  })

  it('keeps every cue gentle: no level above 1, no pitch more than two octaves from the recording', () => {
    for (const [id, d] of Object.entries(SOUNDS)) {
      expect(d.gain, id).toBeGreaterThan(0)
      expect(d.gain, id).toBeLessThanOrEqual(1)
      if ('rate' in d) {
        expect(d.rate, id).toBeGreaterThanOrEqual(0.4)
        expect(d.rate, id).toBeLessThanOrEqual(2.5)
      }
    }
  })

  it('sits the music well under the effects, and ships it compressed (a few megabytes each)', () => {
    for (const t of Object.values(MUSIC)) {
      expect(t.level).toBeLessThan(0.5)
      const size = statSync(`${root}public/audio/music/${t.file}.m4a`).size
      expect(size).toBeGreaterThan(1e6)
      expect(size).toBeLessThan(9e6)
    }
  })

  it('keeps the sound effects small: each screen fetches a group under 600 KB, and the whole folder is under 900 KB', () => {
    const size = (f: string) => statSync(`${root}public/audio/sfx/${f}.m4a`).size
    expect(FILES.reduce((n, f) => n + size(f), 0)).toBeLessThan(900_000)
    for (const [id, g] of Object.entries(GROUPS)) expect(g.reduce((n, f) => n + size(f), 0), id).toBeLessThan(600_000)
  })

  it('gives Matter 1 its own music, never Matter 2\'s Penumbra', () => {
    expect(MUSIC.rest.file).toBe('and-then-we-rest')
    expect(MUSIC.rest.file).not.toBe(MUSIC.penumbra.file)
    expect(MUSIC.rest.file).not.toBe(MUSIC.unraveling.file)
  })

  it('has no file in the folders that the catalogue does not list (so CREDITS.md covers every file shipped)', () => {
    const onDisk = readdirSync(`${root}public/audio/sfx`).map((f) => f.replace(/\.m4a$/, '')).sort()
    expect(onDisk).toEqual([...FILES].sort())
    const music = readdirSync(`${root}public/audio/music`).map((f) => f.replace(/\.m4a$/, '')).sort()
    expect(music).toEqual(Object.values(MUSIC).map((t) => t.file).sort())
  })
})

describe('CREDITS.md', () => {
  const credits = readFileSync(`${root}CREDITS.md`, 'utf8')
  it('carries the exact music lines the game shows', () => {
    for (const l of MUSIC_CREDITS) expect(credits).toContain(l)
  })
  it('credits every Freesound page it names the file of (each with its page address)', () => {
    for (const id of ['370217', '453462', '697217', '814061', '262635', '136542']) expect(credits).toContain(`/sounds/${id}/`)
    for (const name of ['Euphrosyyn', 'kyles', 'dhallcomposer', 'YouMightLikeThis', 'j_p_higgins', 'JoelAudio']) {
      expect(credits, name).toContain(name)
      expect(EFFECT_CREDITS.join(' '), name).toContain(name)
    }
  })
  it('names the source of every sound file', () => {
    for (const f of FILES) expect(credits, f).toContain(`\`${f}\``)
    for (const t of Object.values(MUSIC)) expect(credits).toContain(t.file)
  })
})
