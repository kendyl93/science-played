/**
 * The 5 chapters and their missions, in one place. The map, the planet view and the save module read this file.
 * Missions are numbered within their chapter; the id is `<chapter>-<number>` and the route is `#/<chapter>/<number>`.
 */
export type ChapterId = 'matter' | 'energy' | 'life' | 'space' | 'earth'

export interface MissionInfo {
  /** `matter-1` */
  id: string
  /** 1-based number within its chapter, used in the route */
  number: number
  title: string
  /** false until the mission is playable; the map shows it as coming soon */
  built: boolean
}

export interface ChapterInfo {
  id: ChapterId
  title: string
  /** the book's colour for this chapter's section */
  color: string
  /** in play order; the first one is always unlocked, the others open when the one before is finished */
  missions: MissionInfo[]
}

export const CHAPTERS: readonly ChapterInfo[] = [
  {
    id: 'matter',
    title: 'Matter',
    color: '#2fb8a6', // teal
    missions: [
      { id: 'matter-1', number: 1, title: "Tardi's crossing", built: true },
      // working title: atoms and the subatomic world; the real name comes from its own grilling thread
      { id: 'matter-2', number: 2, title: 'Atoms and the subatomic world', built: false },
    ],
  },
  { id: 'energy', title: 'Energy and Forces', color: '#e0524a', missions: [] }, // red
  { id: 'life', title: 'Life', color: '#3b82e0', missions: [] }, // blue
  { id: 'space', title: 'Space', color: '#f08a2c', missions: [] }, // orange
  { id: 'earth', title: 'Earth', color: '#9b6bd6', missions: [] }, // purple
]

/** The chapter that holds a mission, and the mission's place in it. */
export function findMission(id: string): { chapter: ChapterInfo; mission: MissionInfo; index: number } | undefined {
  for (const chapter of CHAPTERS) {
    const index = chapter.missions.findIndex((m) => m.id === id)
    if (index >= 0) return { chapter, mission: chapter.missions[index], index }
  }
  return undefined
}

/** The hash route of a mission, without the `#`: `/matter/1`. */
export const missionPath = (chapter: ChapterInfo, mission: MissionInfo) => `/${chapter.id}/${mission.number}`
