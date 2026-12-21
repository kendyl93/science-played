import type { ChapterInfo, MissionInfo } from '../data/chapters'
import type { Save, Stars } from '../lib/save'
import type { Reward } from './reward'

/** What a stop on the path shows: a lock, "play", its best stars, or "coming soon". */
export type StopKind = 'locked' | 'play' | 'stars' | 'soon'

export interface StopView {
  id: string
  number: number
  title: string
  built: boolean
  unlocked: boolean
  stars: Stars
  kind: StopKind
}

type SaveRead = Pick<Save, 'bestStars' | 'isUnlocked'>

/** The id of the mission after `id` in its chapter. */
const nextId = (chapter: ChapterInfo, id: string) => {
  const i = chapter.missions.findIndex((m) => m.id === id)
  return i >= 0 ? chapter.missions[i + 1]?.id : undefined
}

/**
 * How each stop looks. With a `reward` the view is rewound to just before the run: the finished mission shows its
 * old stars and, if this was its first finish, the mission after it is still locked. The save already holds the new
 * result by then (the mission writes it at the door); the reward animation then plays the change forward.
 */
export function stopViews(chapter: ChapterInfo, save: SaveRead, rewind?: Reward | null): StopView[] {
  const lockedAgain = rewind && rewind.from === 0 ? nextId(chapter, rewind.mission) : undefined
  return chapter.missions.map((m: MissionInfo) => {
    const stars = rewind && m.id === rewind.mission ? rewind.from : save.bestStars(m.id)
    const unlocked = m.id === lockedAgain ? false : save.isUnlocked(m.id)
    const kind: StopKind = !unlocked ? 'locked' : !m.built ? 'soon' : stars > 0 ? 'stars' : 'play'
    return { id: m.id, number: m.number, title: m.title, built: m.built, unlocked, stars, kind }
  })
}

/**
 * Where the hero stands when the planet view opens: the mission last played, or else the current one (the first
 * built mission you can play and have not finished), or else the first stop.
 */
export function heroSpot(chapter: ChapterInfo, save: SaveRead & Pick<Save, 'lastPlayed'>): string {
  const last = save.lastPlayed(chapter.id)
  if (last && save.isUnlocked(last)) return last
  const current = chapter.missions.find((m) => m.built && save.isUnlocked(m.id) && save.bestStars(m.id) === 0)
  return (current ?? chapter.missions[0]).id
}

/** One beat of the reward animation. `at` is seconds after the planet view has appeared. */
export type RewardBeat = { at: number; kind: 'star'; mission: string; stars: Stars } | { at: number; kind: 'unlock'; mission: string }

export const REWARD_START = 1.9
export const STAR_GAP = 0.7
export const UNLOCK_DELAY = 0.8
/** how long the unlock takes to play out (the lane lights up, the lock breaks) */
export const UNLOCK_LENGTH = 2.2

/** The beats of a reward in order: each new star, then (on a first finish) the next lock. */
export function rewardBeats(chapter: ChapterInfo, r: Reward): RewardBeat[] {
  const beats: RewardBeat[] = []
  let at = REWARD_START
  for (let n = r.from + 1; n <= r.to; n++) {
    beats.push({ at, kind: 'star', mission: r.mission, stars: n as Stars })
    at += STAR_GAP
  }
  const next = nextId(chapter, r.mission)
  if (r.from === 0 && next) beats.push({ at: at - STAR_GAP + UNLOCK_DELAY + 0.35, kind: 'unlock', mission: next })
  return beats
}

/** Seconds from the first frame until the reward has finished. */
export function rewardLength(beats: RewardBeat[]): number {
  const last = beats[beats.length - 1]
  if (!last) return 0
  return last.at + (last.kind === 'unlock' ? UNLOCK_LENGTH : 0.9)
}
