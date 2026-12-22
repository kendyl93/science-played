/// <reference types="node" />
import { existsSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MUSIC_CREDITS } from '../credits'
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

  it('keeps the sound effects small enough to fetch with the screen (under half a megabyte in all)', () => {
    const total = FILES.reduce((n, f) => n + statSync(`${root}public/audio/sfx/${f}.m4a`).size, 0)
    expect(total).toBeLessThan(500_000)
  })
})

describe('CREDITS.md', () => {
  const credits = readFileSync(`${root}CREDITS.md`, 'utf8')
  it('carries the exact music lines the game shows', () => {
    for (const l of MUSIC_CREDITS) expect(credits).toContain(l)
  })
  it('names the source of every sound file', () => {
    for (const f of FILES) expect(credits, f).toContain(`\`${f}\``)
    for (const t of Object.values(MUSIC)) expect(credits).toContain(t.file)
  })
})
