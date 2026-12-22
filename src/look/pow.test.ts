import { describe, expect, it } from 'vitest'
import atmosphere from './atmosphere.ts?raw'
import beams from './beams.ts?raw'
import points from './points.ts?raw'
import matter2Scene from '../missions/matter-2/scene.ts?raw'
import matter2Intro from '../missions/matter-2/introScene.ts?raw'

// pow(negative, y) is NaN in GLSL, and bloom spreads one NaN pixel over the whole screen. Every base in the newer shaders
// is clamped with max(x, 0.). (Older shaders clamp in other ways; this checks the files written to the rule.)
const unclamped = (src: string) => [...src.matchAll(/(?<![\w.])pow\(\s*(?!max\()([^,\n]{0,40})/g)].map((m) => m[0])

describe('GLSL pow', () => {
  it.each([
    ['look/points.ts', points],
    ['look/beams.ts', beams],
    ['matter-2/scene.ts', matter2Scene],
    ['matter-2/introScene.ts', matter2Intro],
    ['look/atmosphere.ts (the sky dome)', atmosphere.slice(atmosphere.indexOf('export function addSkyDome'))],
  ])('%s clamps every pow base with max(x, 0.)', (_, src) => {
    expect(src.length).toBeGreaterThan(100)
    expect(unclamped(src)).toEqual([])
  })

  it('would catch an unclamped base', () => {
    expect(unclamped('float a=pow(1.-ndv,2.6);')).toHaveLength(1)
    expect(unclamped('float a=pow(max(1.-ndv,0.),2.6);')).toHaveLength(0)
  })
})
