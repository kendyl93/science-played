import { describe, expect, it } from 'vitest'
import { CHAPTERS } from '../data/chapters'
import { MISSIONS, MISSION_LOADERS, preloadMission } from '.'

const allMissions = CHAPTERS.flatMap((c) => c.missions)

describe('mission registry', () => {
  it('has a screen for every built mission', () => {
    for (const m of allMissions.filter((m) => m.built)) expect(MISSION_LOADERS, m.id).toHaveProperty([m.id])
  })

  it('has no screen for a mission that is not in the chapters', () => {
    const ids = new Set(allMissions.map((m) => m.id))
    for (const id of Object.keys(MISSION_LOADERS)) expect(ids.has(id), id).toBe(true)
  })

  it('makes one lazy component per mission, the same one every time', () => {
    expect(Object.keys(MISSIONS).sort()).toEqual(Object.keys(MISSION_LOADERS).sort())
    for (const id of Object.keys(MISSIONS)) expect(MISSIONS[id], id).toBe(MISSIONS[id])
  })

  it('loads each mission as a component', async () => {
    for (const [id, load] of Object.entries(MISSION_LOADERS)) {
      const mod = await load()
      expect(typeof mod.default, id).toBe('function')
    }
  })

  it('ignores a preload for an unknown mission', () => {
    expect(() => preloadMission('nope-9')).not.toThrow()
  })
})
